@AGENTS.md

## Hooks

- [.claude/hooks/block_secrets.py](.claude/hooks/block_secrets.py) blocks `git add` and `git commit` that would stage a secret.
- [.claude/hooks/block_aws_cli.py](.claude/hooks/block_aws_cli.py) blocks every `aws` CLI command.
- [.claude/hooks/lint_format.py](.claude/hooks/lint_format.py) runs ESLint and Prettier on changed files when Claude stops, once the workspace has a root `package.json`.
