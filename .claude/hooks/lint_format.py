"""Claude Code Stop hook: auto-fix lint and format the files changed in the working tree.

Every changed TypeScript, JavaScript, HTML, SCSS, CSS, JSON and YAML file goes through prettier --write, using the
config at the repo root. TypeScript, JavaScript and HTML files also go through eslint --fix, run once per ESLint
config: each file is linted by the nearest eslint.config.* above it (apps/web, apps/api, infra each have their own).
There is no folder list on purpose; what to skip comes from .prettierignore and the ignores in each ESLint config.
Markdown is not formatted, so docs keep their hand-written layout. Before the workspace has a root package.json,
the hook does nothing.
If errors remain that cannot be fixed automatically, the hook blocks the stop once and hands them to Claude;
when stop_hook_active is already true it only reports them to the user, so it can never loop.
Output is capped so a large error list does not flood the context.
"""

import hashlib
import json
import os
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(os.environ.get("CLAUDE_PROJECT_DIR") or Path(__file__).resolve().parents[2])
ESLINT_EXT = {".ts", ".js", ".mjs", ".cjs", ".html"}
PRETTIER_EXT = ESLINT_EXT | {".scss", ".css", ".json", ".yaml", ".yml"}
ESLINT_CONFIGS = ("eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts")
SKIP_NAMES = {"pnpm-lock.yaml"}
MAX_REPORT = 4000


def changed_files() -> list[str]:
    out = subprocess.run(
        ["git", "status", "--porcelain", "-z", "--untracked-files=all"],
        cwd=ROOT,
        capture_output=True,
        check=True,
    ).stdout.decode()
    entries = out.split("\0")
    files, i = [], 0
    while i < len(entries):
        entry = entries[i]
        i += 1
        if len(entry) < 4:
            continue
        status, path = entry[:2], entry[3:]
        if status[0] in "RC":
            i += 1
        if "D" in status or not (ROOT / path).is_file():
            continue
        files.append(path)
    return files


def eslint_root(path: str) -> Path | None:
    folder = (ROOT / path).parent
    while True:
        if any((folder / name).is_file() for name in ESLINT_CONFIGS):
            return folder
        if folder == ROOT:
            return None
        folder = folder.parent


def binary(name: str, folder: Path) -> Path | None:
    for base in (folder, ROOT):
        candidate = base / "node_modules" / ".bin" / name
        if candidate.is_file():
            return candidate
    return None


def digest(paths: list[str]) -> dict[str, str]:
    return {p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for p in paths if (ROOT / p).is_file()}


def run(cmd: list[str], cwd: Path = ROOT) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)


def main() -> None:
    payload = json.loads(sys.stdin.read() or "{}")
    if not (ROOT / "package.json").is_file():
        return
    files =[f for f in changed_files() if Path(f).name not in SKIP_NAMES]
    fmt = [f for f in files if Path(f).suffix in PRETTIER_EXT]
    lint: dict[Path, list[str]] = defaultdict(list)
    for f in files:
        if Path(f).suffix in ESLINT_EXT and (folder := eslint_root(f)):
            lint[folder].append(f)
    if not fmt and not lint:
        return

    prettier = binary("prettier", ROOT)
    if fmt and not prettier:
        print(json.dumps({"systemMessage": "prettier is missing: run pnpm install at the repo root"}))
        return

    before = digest(fmt + [f for group in lint.values() for f in group])
    problems: list[str] = []
    for folder, group in lint.items():
        eslint = binary("eslint", folder)
        if not eslint:
            problems.append(f"eslint is missing for {folder.relative_to(ROOT)}: run pnpm install")
            continue
        args = [str(ROOT / f) for f in group]
        run([str(eslint), "--fix", "--no-warn-ignored", *args], cwd=folder)
        result = run([str(eslint), "--format", "unix", "--no-warn-ignored", *args], cwd=folder)
        if result.returncode != 0:
            problems.append(f"eslint ({folder.relative_to(ROOT)}):\n" + (result.stdout + result.stderr).strip())
    if fmt:
        run([str(prettier), "--write", "--ignore-unknown", "--log-level", "warn", *fmt])
    after = digest(list(before))
    touched = [p for p in before if before[p] != after.get(p)]

    if problems:
        report = "\n\n".join(problems)[:MAX_REPORT]
        if payload.get("stop_hook_active"):
            print(json.dumps({"systemMessage": "Lint errors remain after auto-fix:\n" + report}))
        else:
            reason = "Lint errors remain after auto-fix. Fix them, then stop:\n" + report
            print(json.dumps({"decision": "block", "reason": reason}))
        return
    if touched:
        print(json.dumps({"systemMessage": f"Lint/format auto-fixed {len(touched)} file(s): " + ", ".join(touched)}))


if __name__ == "__main__":
    main()
