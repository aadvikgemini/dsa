"""CLI to sync solutions, prevent duplicates, commit changes, and refresh stats."""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

from config import CODEFORCES_DIR, LEETCODE_DIR, REPO_ROOT
from organize import (
    code_digest,
    format_codeforces_filename,
    format_leetcode_filename,
    format_solution_content,
    resolve_codeforces_bucket,
    resolve_leetcode_topic,
)
from stats import update_readme


def _run_git(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        cwd=REPO_ROOT,
        text=True,
        capture_output=True,
        check=False,
    )


def sync_solution(
    platform: str,
    problem_id: str,
    title: str,
    code: str,
    difficulty: str = "Unknown",
    tags: list[str] | None = None,
    language: str = "Python",
    ext: str = ".py",
    url: str = "",
    time_complexity: str = "",
    space_complexity: str = "",
    submission_id: str = "",
    contest_id: str = "",
    index: str = "",
    rating: str | int | None = None,
    auto_commit: bool = False,
) -> tuple[Path, bool]:
    """Write a solution file if new or changed. Returns (target_path, changed)."""
    tags = tags or []
    platform_norm = platform.strip().lower()

    if platform_norm == "leetcode":
        topic_folder = resolve_leetcode_topic(tags)
        filename = format_leetcode_filename(problem_id, title, ext=ext)
        target_dir = LEETCODE_DIR / topic_folder
        topic_label = ", ".join(tags) if tags else topic_folder
        platform_label = "LeetCode"
    elif platform_norm == "codeforces":
        bucket = resolve_codeforces_bucket(rating)
        filename = format_codeforces_filename(contest_id or problem_id, index, title, ext=ext)
        target_dir = CODEFORCES_DIR / bucket
        topic_label = ", ".join(tags) if tags else f"Rating {bucket}"
        platform_label = "Codeforces"
        difficulty = str(rating) if rating else bucket
    else:
        raise ValueError(f"Unsupported platform: {platform}")

    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / filename
    if not target_path.resolve().is_relative_to(REPO_ROOT.resolve()):
        raise ValueError(f"Refusing to write outside repository root: {target_path}")

    if target_path.exists():
        existing_text = target_path.read_text(encoding="utf-8")
        if code_digest(existing_text, ext=ext) == code_digest(code, ext=ext):
            return target_path, False

    metadata = {
        "title": title,
        "problem_id": problem_id,
        "platform": platform_label,
        "difficulty": difficulty,
        "topic": topic_label,
        "language": language,
        "time_complexity": time_complexity,
        "space_complexity": space_complexity,
        "url": url,
        "submission_id": submission_id,
    }
    formatted = format_solution_content(metadata, code, ext=ext)
    target_path.write_text(formatted, encoding="utf-8")

    update_readme(fetch_remote=False)

    if auto_commit:
        rel_solution = target_path.relative_to(REPO_ROOT).as_posix()
        _run_git(["add", rel_solution, "README.md"])
        diff_check = _run_git(["diff", "--cached", "--quiet"])
        if diff_check.returncode != 0:
            msg = f"feat({platform_norm}): add {target_path.stem} ({difficulty})"
            _run_git(["commit", "-m", msg])

    return target_path, True


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Sync DSA solutions and update repository statistics.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    stats_cmd = subparsers.add_parser("stats", help="Recalculate statistics and update README.md")
    stats_cmd.add_argument("--remote", action="store_true", help="Also query public LeetCode/Codeforces APIs")

    add_cmd = subparsers.add_parser("add", help="Add or update a solution file with standardized metadata")
    add_cmd.add_argument("--platform", required=True, choices=["leetcode", "codeforces"])
    add_cmd.add_argument("--id", required=True, dest="problem_id", help="Problem ID (e.g., 1 or 4A)")
    add_cmd.add_argument("--title", required=True, help="Problem title")
    add_cmd.add_argument("--file", required=True, type=Path, help="Path to source code file")
    add_cmd.add_argument("--difficulty", default="Unknown")
    add_cmd.add_argument("--tags", default="", help="Comma-separated topic tags")
    add_cmd.add_argument("--language", default="Python")
    add_cmd.add_argument("--url", default="")
    add_cmd.add_argument("--time", dest="time_complexity", default="")
    add_cmd.add_argument("--space", dest="space_complexity", default="")
    add_cmd.add_argument("--contest-id", default="")
    add_cmd.add_argument("--index", default="")
    add_cmd.add_argument("--rating", default="")
    add_cmd.add_argument("--commit", action="store_true", help="Create a Git commit if changed")

    args = parser.parse_args(argv)

    if args.command == "stats":
        result = update_readme(fetch_remote=args.remote)
        print(
            f"README updated: {result['total_synced']} solutions "
            f"(LeetCode: {result['leetcode_synced']}, Codeforces: {result['codeforces_synced']})"
        )
        return 0

    if args.command == "add":
        if not args.file.exists():
            print(f"Error: source file not found: {args.file}", file=sys.stderr)
            return 1
        code = args.file.read_text(encoding="utf-8")
        tags = [t.strip() for t in args.tags.split(",") if t.strip()]
        target, changed = sync_solution(
            platform=args.platform,
            problem_id=args.problem_id,
            title=args.title,
            code=code,
            difficulty=args.difficulty,
            tags=tags,
            language=args.language,
            ext=args.file.suffix or ".py",
            url=args.url,
            time_complexity=args.time_complexity,
            space_complexity=args.space_complexity,
            contest_id=args.contest_id,
            index=args.index,
            rating=args.rating or None,
            auto_commit=args.commit,
        )
        rel = target.relative_to(REPO_ROOT)
        if changed:
            print(f"Synced: {rel}")
        else:
            print(f"Skipped (unchanged duplicate): {rel}")
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
