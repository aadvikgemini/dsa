"""Validate the Chrome Extension (Manifest V3) directory before loading in Chrome."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

EXT_DIR = Path(__file__).resolve().parent.parent / "automation" / "chrome-extension"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def validate_extension(ext_dir: Path = EXT_DIR) -> list[str]:
    """Return a list of validation errors (empty if valid)."""
    errors: list[str] = []
    manifest_path = ext_dir / "manifest.json"
    if not manifest_path.is_file():
        return [f"Missing manifest.json in {ext_dir}"]

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return [f"Invalid JSON in manifest.json: {exc}"]

    if manifest.get("manifest_version") != 3:
        errors.append(f"Expected manifest_version 3, got {manifest.get('manifest_version')!r}")

    for req in ("name", "version"):
        if not manifest.get(req):
            errors.append(f"Missing required manifest field: {req}")

    # Collect all referenced files
    referenced_files: list[str] = []
    sw = manifest.get("background", {}).get("service_worker")
    if sw:
        referenced_files.append(sw)
    else:
        errors.append("Missing background.service_worker")

    for cs in manifest.get("content_scripts", []):
        referenced_files.extend(cs.get("js", []))
        referenced_files.extend(cs.get("css", []))

    for war in manifest.get("web_accessible_resources", []):
        referenced_files.extend(war.get("resources", []))

    action = manifest.get("action", {})
    if action.get("default_popup"):
        referenced_files.append(action["default_popup"])
    for icon_path in action.get("default_icon", {}).values():
        referenced_files.append(icon_path)
    for icon_path in manifest.get("icons", {}).values():
        referenced_files.append(icon_path)

    for rel in sorted(set(referenced_files)):
        target = ext_dir / rel
        if not target.is_file():
            errors.append(f"Referenced file does not exist: {rel}")
        elif target.suffix.lower() == ".png":
            if target.read_bytes()[:8] != PNG_MAGIC:
                errors.append(f"Invalid PNG header in icon: {rel}")

    # Check popup.html local script/stylesheet references
    popup_rel = action.get("default_popup")
    if popup_rel and (ext_dir / popup_rel).is_file():
        html = (ext_dir / popup_rel).read_text(encoding="utf-8")
        for ref in re.findall(r'(?:src|href)="([^"]+)"', html):
            if not ref.startswith(("http://", "https://")) and not (ext_dir / ref).is_file():
                errors.append(f"Missing file referenced in {popup_rel}: {ref}")

    # Run node --check on JS files if Node.js is available
    node_bin = shutil.which("node")
    if node_bin:
        for js_file in sorted(ext_dir.glob("*.js")):
            proc = subprocess.run([node_bin, "--check", str(js_file)], capture_output=True, text=True, check=False)
            if proc.returncode != 0:
                errors.append(f"JS syntax error in {js_file.name}: {proc.stderr.strip()}")

    return errors


def main() -> int:
    errors = validate_extension()
    if errors:
        print("Extension validation FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print("Extension validation PASSED: manifest.json, all referenced files, icons, and JS syntax are valid.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
