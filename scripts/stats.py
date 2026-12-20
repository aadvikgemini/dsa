"""Repository statistics calculator and README updater."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from config import (
    CODEFORCES_DIR,
    CODEFORCES_HANDLE,
    CODEFORCES_PROFILE_URL,
    LEETCODE_DIR,
    LEETCODE_PROFILE_URL,
    LEETCODE_USERNAME,
    README_PATH,
    README_TOPICS,
    REPO_ROOT,
    SOLUTION_EXTENSIONS,
)
from organize import parse_solution_metadata


def collect_solutions() -> list[dict[str, Any]]:
    """Scan LeetCode/ and Codeforces/ for unique solution files."""
    seen_keys: set[tuple[str, str]] = set()
    solutions: list[dict[str, Any]] = []

    for platform, base_dir in [("LeetCode", LEETCODE_DIR), ("Codeforces", CODEFORCES_DIR)]:
        if not base_dir.exists():
            continue
        for file_path in sorted(base_dir.rglob("*")):
            if not file_path.is_file() or file_path.suffix.lower() not in SOLUTION_EXTENSIONS:
                continue

            meta = parse_solution_metadata(file_path)
            problem_id = meta.get("problem_id") or file_path.stem.split("-", 1)[0]
            dedup_key = (platform.lower(), problem_id.lower())
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)

            rel_path = file_path.relative_to(REPO_ROOT).as_posix()
            folder = file_path.parent.name
            solutions.append(
                {
                    "platform": platform,
                    "problem_id": problem_id,
                    "title": meta.get("title") or file_path.stem,
                    "difficulty": meta.get("difficulty", "Unknown"),
                    "topic": meta.get("topic") or folder,
                    "folder": folder,
                    "language": meta.get("language") or file_path.suffix.lstrip(".").upper(),
                    "time_complexity": meta.get("time_complexity", "—"),
                    "space_complexity": meta.get("space_complexity", "—"),
                    "url": meta.get("url", ""),
                    "rel_path": rel_path,
                    "mtime": file_path.stat().st_mtime,
                }
            )
    return solutions


def fetch_codeforces_public_stats(handle: str = CODEFORCES_HANDLE, timeout: int = 5) -> dict[str, Any] | None:
    """Fetch public user.info and solved count from the official Codeforces API."""
    try:
        info_url = f"https://codeforces.com/api/user.info?handles={handle}"
        req = urllib.request.Request(info_url, headers={"User-Agent": "DSA-Portfolio-Stats/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            info_data = json.loads(resp.read().decode("utf-8"))
        if info_data.get("status") != "OK" or not info_data.get("result"):
            return None
        user = info_data["result"][0]

        status_url = f"https://codeforces.com/api/user.status?handle={handle}&from=1&count=1000"
        req_status = urllib.request.Request(status_url, headers={"User-Agent": "DSA-Portfolio-Stats/1.0"})
        solved_ids: set[str] = set()
        contests: set[int] = set()
        with urllib.request.urlopen(req_status, timeout=timeout) as resp:
            status_data = json.loads(resp.read().decode("utf-8"))
            if status_data.get("status") == "OK":
                for sub in status_data.get("result", []):
                    if sub.get("verdict") == "OK":
                        prob = sub.get("problem", {})
                        pid = f"{prob.get('contestId', '')}{prob.get('index', '')}"
                        if pid:
                            solved_ids.add(pid)
                    cid = sub.get("contestId")
                    author_type = sub.get("author", {}).get("participantType")
                    if cid and author_type == "CONTESTANT":
                        contests.add(cid)

        return {
            "handle": user.get("handle", handle),
            "rating": user.get("rating"),
            "max_rating": user.get("maxRating"),
            "rank": user.get("rank", "Unrated"),
            "solved_count": len(solved_ids),
            "contests": len(contests),
        }
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None


def fetch_leetcode_public_stats(username: str = LEETCODE_USERNAME, timeout: int = 5) -> dict[str, int] | None:
    """Fetch public problem counts from LeetCode GraphQL API if reachable."""
    query = """
    query getUserProfile($username: String!) {
      matchedUser(username: $username) {
        submitStats {
          acSubmissionNum {
            difficulty
            count
          }
        }
      }
    }
    """
    payload = json.dumps({"query": query, "variables": {"username": username}}).encode("utf-8")
    req = urllib.request.Request(
        "https://leetcode.com/graphql",
        data=payload,
        headers={
            "Content-Type": "application/json",
            "User-Agent": "DSA-Portfolio-Stats/1.0",
            "Referer": "https://leetcode.com/",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        matched = data.get("data", {}).get("matchedUser")
        if not matched:
            return None
        counts = {"All": 0, "Easy": 0, "Medium": 0, "Hard": 0}
        for item in matched.get("submitStats", {}).get("acSubmissionNum", []):
            diff = item.get("difficulty")
            if diff in counts:
                counts[diff] = int(item.get("count", 0))
        return counts
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None


def compute_stats(fetch_remote: bool = False) -> dict[str, Any]:
    """Compute local repository statistics and optional remote profile metrics."""
    solutions = collect_solutions()
    lc_solutions = [s for s in solutions if s["platform"] == "LeetCode"]
    cf_solutions = [s for s in solutions if s["platform"] == "Codeforces"]

    lc_diff = {"Easy": 0, "Medium": 0, "Hard": 0}
    for s in lc_solutions:
        d = s["difficulty"].capitalize()
        if d in lc_diff:
            lc_diff[d] += 1

    topic_counts: dict[str, int] = {}
    for s in lc_solutions:
        folder = s["folder"]
        topic_counts[folder] = topic_counts.get(folder, 0) + 1

    covered_topics = sum(1 for _, path in README_TOPICS if topic_counts.get(Path(path).name, 0) > 0)
    total_topics = len(README_TOPICS)
    coverage_pct = round((covered_topics / total_topics) * 100) if total_topics else 0

    remote_lc = fetch_leetcode_public_stats() if fetch_remote else None
    remote_cf = fetch_codeforces_public_stats() if fetch_remote else None

    return {
        "total_synced": len(solutions),
        "leetcode_synced": len(lc_solutions),
        "codeforces_synced": len(cf_solutions),
        "leetcode_difficulty": lc_diff,
        "topic_counts": topic_counts,
        "covered_topics": covered_topics,
        "total_topics": total_topics,
        "coverage_pct": coverage_pct,
        "solutions": solutions,
        "remote_lc": remote_lc,
        "remote_cf": remote_cf,
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }


def _replace_marker_block(text: str, tag: str, replacement: str) -> str:
    pattern = re.compile(
        rf"(<!-- {tag}:START -->)(.*?)(<!-- {tag}:END -->)",
        re.DOTALL,
    )
    if not pattern.search(text):
        return text
    return pattern.sub(rf"\1\n{replacement}\n\3", text, count=1)


def _topic_status(count: int) -> str:
    if count == 0:
        return "Planned"
    if count < 5:
        return "In Progress"
    return "Active"


def render_platform_block(stats: dict[str, Any]) -> str:
    """Render the Platform Overview markdown block."""
    lc_diff = stats["leetcode_difficulty"]
    remote_lc = stats["remote_lc"]
    remote_cf = stats["remote_cf"]

    lc_solved = remote_lc["All"] if remote_lc else stats["leetcode_synced"]
    lc_easy = remote_lc["Easy"] if remote_lc else lc_diff["Easy"]
    lc_med = remote_lc["Medium"] if remote_lc else lc_diff["Medium"]
    lc_hard = remote_lc["Hard"] if remote_lc else lc_diff["Hard"]
    lc_source = "LeetCode Profile + Repo" if remote_lc else "Synced Repository"

    cf_solved = remote_cf["solved_count"] if remote_cf else stats["codeforces_synced"]
    cf_rating = (
        f"{remote_cf['rating']} ({remote_cf['rank']})"
        if remote_cf and remote_cf.get("rating") is not None
        else "Unrated / Not yet rated"
    )
    cf_contests = str(remote_cf["contests"]) if remote_cf else "0 (local)"
    cf_source = "Codeforces API" if remote_cf else "Synced Repository"

    return (
        f"| Platform | Solved | Breakdown / Rating | Source | Profile |\n"
        f"| :--- | :---: | :--- | :--- | :--- |\n"
        f"| **LeetCode** | `{lc_solved}` | Easy: `{lc_easy}` · Medium: `{lc_med}` · Hard: `{lc_hard}` | {lc_source} | [Aadvik_Gemini]({LEETCODE_PROFILE_URL}) |\n"
        f"| **Codeforces** | `{cf_solved}` | Rating: `{cf_rating}` · Contests: `{cf_contests}` | {cf_source} | [AadvikGemini__]({CODEFORCES_PROFILE_URL}) |"
    )


def render_topics_block(stats: dict[str, Any]) -> str:
    """Render the DSA Topics table."""
    lines = [
        "| Topic | Problems Solved | Learning Status | Folder |",
        "| :--- | :---: | :--- | :--- |",
    ]
    topic_counts = stats["topic_counts"]
    for display_name, rel_folder in README_TOPICS:
        folder_key = Path(rel_folder).name
        count = topic_counts.get(folder_key, 0)
        status = _topic_status(count)
        lines.append(f"| {display_name} | `{count}` | {status} | [`{rel_folder}/`](./{rel_folder}) |")
    return "\n".join(lines)


def render_stats_block(stats: dict[str, Any]) -> str:
    """Render the Progress Tracking summary table."""
    return (
        f"| Metric | Value |\n"
        f"| :--- | :--- |\n"
        f"| **Total Synced Solutions** | `{stats['total_synced']}` |\n"
        f"| **LeetCode Solutions** | `{stats['leetcode_synced']}` |\n"
        f"| **Codeforces Solutions** | `{stats['codeforces_synced']}` |\n"
        f"| **Topic Coverage** | `{stats['covered_topics']} / {stats['total_topics']}` (`{stats['coverage_pct']}%`) |\n"
        f"| **Last Synchronization** | `{stats['updated_at']}` |"
    )


def _escape_md_cell(value: Any) -> str:
    """Escape Markdown table delimiters and newlines in dynamic metadata cells."""
    text = str(value).replace("\r", " ").replace("\n", " ")
    return text.replace("|", "\\|")


def render_featured_block(stats: dict[str, Any]) -> str:
    """Render Featured Solutions from actual existing repository files."""
    solutions = sorted(stats["solutions"], key=lambda s: s["mtime"], reverse=True)[:5]
    if not solutions:
        return (
            "_No solutions synced yet. Once your first accepted submission is synced via the Chrome extension "
            "or `scripts/sync.py`, featured solutions will appear here automatically._"
        )
    lines = [
        "| Problem | Platform | Difficulty | Topic | Complexity | Solution |",
        "| :--- | :--- | :---: | :--- | :--- | :--- |",
    ]
    for s in solutions:
        comp = f"T: `{_escape_md_cell(s['time_complexity'])}` / S: `{_escape_md_cell(s['space_complexity'])}`"
        lines.append(
            f"| {_escape_md_cell(s['title'])} | {_escape_md_cell(s['platform'])} | {_escape_md_cell(s['difficulty'])} | {_escape_md_cell(s['topic'])} | {comp} | [`{Path(s['rel_path']).name}`](./{s['rel_path']}) |"
        )
    return "\n".join(lines)


def update_readme(fetch_remote: bool = False) -> dict[str, Any]:
    """Recalculate stats and update dynamic blocks in README.md."""
    stats = compute_stats(fetch_remote=fetch_remote)
    if not README_PATH.exists():
        return stats

    content = README_PATH.read_text(encoding="utf-8")
    content = _replace_marker_block(content, "PLATFORM", render_platform_block(stats))
    content = _replace_marker_block(content, "TOPICS", render_topics_block(stats))
    content = _replace_marker_block(content, "STATS", render_stats_block(stats))
    content = _replace_marker_block(content, "FEATURED", render_featured_block(stats))
    README_PATH.write_text(content, encoding="utf-8")
    return stats


if __name__ == "__main__":
    result = update_readme(fetch_remote=True)
    print(
        f"Updated README stats: {result['total_synced']} total "
        f"({result['leetcode_synced']} LeetCode, {result['codeforces_synced']} Codeforces)"
    )
