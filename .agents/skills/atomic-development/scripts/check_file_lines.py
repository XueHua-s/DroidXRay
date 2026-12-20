#!/usr/bin/env python3
"""Check that production business-code files stay within the atomic LOC budget."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

BUSINESS_EXTENSIONS = {
    ".kt", ".java", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".scss",
}
IGNORED_DIRS = {
    ".git", ".gradle", ".idea", ".kotlin", ".agents", ".claude",
    "build", "dist", "dist-ssr", "node_modules", "out", "tmp",
}
TEST_PATH_MARKERS = (
    "/src/test/", "/src/androidTest/", "/__tests__/",
)


def is_ignored(rel_path: Path, include_tests: bool) -> bool:
    if any(part in IGNORED_DIRS for part in rel_path.parts):
        return True
    if rel_path.suffix not in BUSINESS_EXTENSIONS:
        return True
    if rel_path.name.endswith(("_pb2.py", ".d.ts")):
        return True
    posix = "/" + rel_path.as_posix()
    if not include_tests and (
        any(marker in posix for marker in TEST_PATH_MARKERS)
        or rel_path.stem.endswith(("Test", "Tests", ".test", ".spec"))
    ):
        return True
    return False


def collect_files(root: Path, changed_only: bool, include_tests: bool) -> list[Path]:
    if changed_only:
        proc = subprocess.run(
            ["git", "-C", str(root), "status", "--porcelain", "-z", "-uall"],
            capture_output=True,
            check=False,
        )
        if proc.returncode != 0:
            err = proc.stderr.decode("utf-8", errors="replace").strip()
            print(f"error: git status failed: {err}", file=sys.stderr)
            sys.exit(2)
        candidates: list[Path] = []
        entries = proc.stdout.split(b"\0")
        idx = 0
        while idx < len(entries):
            raw = entries[idx]
            idx += 1
            if not raw or len(raw) < 4:
                continue
            status = raw[:2].decode("ascii", errors="replace")
            path_bytes = raw[3:]
            # For renames/copies in -z mode, the next NUL token is the original path.
            if status[0] in ("R", "C") or status[1] in ("R", "C"):
                idx += 1
            if "D" in status:
                continue
            rel = Path(path_bytes.decode("utf-8", errors="surrogateescape"))
            full = root / rel
            if full.is_file() and not is_ignored(rel, include_tests):
                candidates.append(rel)
        return sorted(set(candidates))

    return sorted(
        p.relative_to(root)
        for p in root.rglob("*")
        if p.is_file() and not is_ignored(p.relative_to(root), include_tests)
    )


def count_lines(path: Path) -> int:
    with path.open("rb") as fh:
        return sum(1 for _ in fh)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Verify business-code files stay at or below the atomic line limit."
    )
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="Repository root directory")
    parser.add_argument("--max-lines", type=int, default=500, help="Hard line ceiling (default: 500)")
    parser.add_argument("--warn-lines", type=int, default=400, help="Soft warning threshold (default: 400)")
    parser.add_argument("--changed-only", action="store_true", help="Inspect only Git-modified/untracked files")
    parser.add_argument("--include-tests", action="store_true", help="Also check test files")
    parser.add_argument("--json", action="store_true", help="Emit structured JSON summary")
    args = parser.parse_args()

    if args.warn_lines > args.max_lines:
        print("error: --warn-lines must be <= --max-lines", file=sys.stderr)
        return 2

    root = args.root.resolve()
    files = collect_files(root, args.changed_only, args.include_tests)
    violations: list[dict[str, object]] = []
    warnings: list[dict[str, object]] = []

    for rel in files:
        loc = count_lines(root / rel)
        entry = {"path": rel.as_posix(), "lines": loc}
        if loc > args.max_lines:
            violations.append(entry)
        elif loc >= args.warn_lines:
            warnings.append(entry)

    if args.json:
        print(json.dumps({
            "checked": len(files),
            "maxLines": args.max_lines,
            "warnLines": args.warn_lines,
            "warnings": warnings,
            "violations": violations,
        }, indent=2))
    else:
        for w in warnings:
            print(f"WARN  {w['lines']:>4} LOC  {w['path']} (approaching {args.max_lines}-line cap)")
        for v in violations:
            print(f"FAIL  {v['lines']:>4} LOC  {v['path']} (exceeds {args.max_lines}-line cap; split along cohesive domain boundaries)")
        if not violations:
            print(f"OK: checked {len(files)} business source file(s); 0 exceed {args.max_lines} LOC.")

    return 1 if violations else 0


if __name__ == "__main__":
    raise SystemExit(main())
