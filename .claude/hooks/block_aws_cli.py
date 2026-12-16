"""Claude Code PreToolUse hook for Bash: block every `aws` CLI command, read-only ones included.

The AWS profiles on this machine do not grant Claude those permissions; the user checks AWS resources in the console.
Exit code 2 blocks the command and hands the reason to Claude.
"""

import json
import re
import shlex
import sys
from pathlib import Path

PREFIXES = {"sudo", "env", "time", "command", "exec", "nohup", "xargs"}


def runs_aws(command: str) -> bool:
    command = re.sub(r"<<-?\s*['\"]?(\w+)['\"]?[^\n]*\n.*?\n\s*\1\s*(\n|$)", "\n", command, flags=re.S)
    for part in re.split(r"&&|\|\||;|\||\n|\$\(", command):
        try:
            tokens = shlex.split(part)
        except ValueError:
            tokens = part.split()
        i = 0
        while i < len(tokens) and (tokens[i] in PREFIXES or re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*=.*", tokens[i])):
            i += 1
        if i < len(tokens) and Path(tokens[i]).name == "aws":
            return True
    return False


def main() -> None:
    payload = json.loads(sys.stdin.read() or "{}")
    command = payload.get("tool_input", {}).get("command", "")
    if "aws" in command and runs_aws(command):
        print(
            "Blocked: do not run the aws CLI in this project. Tell the user what to check in the AWS console instead.",
            file=sys.stderr,
        )
        sys.exit(2)


if __name__ == "__main__":
    main()
