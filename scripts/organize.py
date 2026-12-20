"""Utilities for solution naming, topic routing, and metadata formatting."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Iterable

from config import CODEFORCES_BUCKETS, TAG_TO_FOLDER, TOPIC_PRIORITY

METADATA_FIELDS = [
    ("title", "Problem"),
    ("problem_id", "Problem ID"),
    ("platform", "Platform"),
    ("difficulty", "Difficulty"),
    ("topic", "Topic"),
    ("language", "Language"),
    ("time_complexity", "Time Complexity"),
    ("space_complexity", "Space Complexity"),
    ("url", "Link"),
    ("submission_id", "Submission ID"),
]

HEADER_KEY_TO_FIELD = {label.lower(): key for key, label in METADATA_FIELDS}


def slugify(text: str) -> str:
    """Convert a problem title or slug into lowercase kebab-case."""
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", text.strip().lower())
    return cleaned.strip("-") or "solution"


def format_leetcode_filename(problem_id: str | int, slug: str, ext: str = ".py") -> str:
    """Format LeetCode filename like 0001-two-sum.py."""
    ext = ext if ext.startswith(".") else f".{ext}"
    num_str = str(problem_id).strip()
    padded = num_str.zfill(4) if num_str.isdigit() else slugify(num_str)
    return f"{padded}-{slugify(slug)}{ext}"


def format_codeforces_filename(
    contest_id: str | int,
    index: str,
    title: str,
    ext: str = ".py",
) -> str:
    """Format Codeforces filename like 0004A-watermelon.py."""
    ext = ext if ext.startswith(".") else f".{ext}"
    contest_str = str(contest_id).strip()
    padded_contest = contest_str.zfill(4) if contest_str.isdigit() else slugify(contest_str)
    idx = re.sub(r"[^a-zA-Z0-9]", "", index.strip().upper())
    return f"{padded_contest}{idx}-{slugify(title)}{ext}"


def resolve_leetcode_topic(tags: Iterable[str]) -> str:
    """Map LeetCode topic tags to the most specific canonical folder."""
    matched_folders = set()
    for tag in tags:
        folder = TAG_TO_FOLDER.get(tag.strip().lower())
        if folder:
            matched_folders.add(folder)

    for candidate in TOPIC_PRIORITY:
        if candidate in matched_folders:
            return candidate
    return "Miscellaneous"


def resolve_codeforces_bucket(rating: int | str | None) -> str:
    """Map a Codeforces problem rating to a repository bucket folder."""
    if rating is None or str(rating).strip() == "":
        return "Unrated"
    try:
        value = int(rating)
    except ValueError:
        return "Unrated"
    bucket = str((value // 100) * 100)
    return bucket if bucket in CODEFORCES_BUCKETS else "Unrated"


def comment_prefix_for_ext(ext: str) -> str:
    """Return single-line comment prefix for the given file extension."""
    ext = ext.lower()
    if ext in {".py"}:
        return "#"
    return "//"


def strip_existing_header(code: str, prefix: str = "#") -> str:
    """Remove an existing metadata header block at the top of a file."""
    lines = code.splitlines()
    idx = 0
    while idx < len(lines):
        stripped = lines[idx].strip()
        if not stripped:
            idx += 1
            continue
        if stripped.startswith(prefix):
            body = stripped[len(prefix) :].strip()
            key_part = body.split(":", 1)[0].strip().lower() if ":" in body else ""
            if key_part in HEADER_KEY_TO_FIELD:
                idx += 1
                continue
        break
    remaining = "\n".join(lines[idx:]).lstrip("\n")
    return remaining


def build_solution_header(metadata: dict, prefix: str = "#") -> str:
    """Build a standardized metadata header block."""
    lines = []
    for key, label in METADATA_FIELDS:
        val = metadata.get(key)
        if val is not None and str(val).strip() != "":
            lines.append(f"{prefix} {label}: {str(val).strip()}")
    return "\n".join(lines)


def format_solution_content(metadata: dict, code: str, ext: str = ".py") -> str:
    """Combine standardized metadata header with untouched solution code."""
    prefix = comment_prefix_for_ext(ext)
    clean_code = strip_existing_header(code, prefix=prefix).rstrip() + "\n"
    header = build_solution_header(metadata, prefix=prefix)
    if header:
        return f"{header}\n\n{clean_code}"
    return clean_code


def parse_solution_metadata(file_path: Path) -> dict[str, str]:
    """Read metadata header fields from the top of a solution file."""
    metadata: dict[str, str] = {}
    prefix = comment_prefix_for_ext(file_path.suffix)
    try:
        text = file_path.read_text(encoding="utf-8")
    except OSError:
        return metadata

    for line in text.splitlines()[:25]:
        stripped = line.strip()
        if not stripped:
            continue
        if not stripped.startswith(prefix):
            break
        body = stripped[len(prefix) :].strip()
        if ":" not in body:
            break
        key_raw, value_raw = body.split(":", 1)
        field = HEADER_KEY_TO_FIELD.get(key_raw.strip().lower())
        if field:
            metadata[field] = value_raw.strip()
    return metadata


def code_digest(code: str, ext: str = ".py") -> str:
    """Compute a stable SHA-256 hash of the algorithm code (ignoring header)."""
    prefix = comment_prefix_for_ext(ext)
    normalized = strip_existing_header(code, prefix=prefix).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()
