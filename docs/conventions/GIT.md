# Git

Rules for writing branch names, commits and pull requests.

## Branches

- Every change is made on a new branch created from `main` and reaches `main` through a pull request.
- A change that touches only docs (`*.md`, `docs/`) may be committed directly to `main`.
- `<type>/<short-description>` in kebab-case, with a commit type: `feat/leave-request-form`, `fix/timesheet-month-end`.

## Commits

- Conventional Commits: `<type>(<scope>): <description>`.
- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Scopes:

| Scope | Files |
| --- | --- |
| `web` | `apps/web/` |
| `api` | `apps/api/` |
| `infra` | `infra/` |
| `ci` | `.github/` |
| `adr` | `docs/decisions/` |
| `conventions` | `docs/conventions/` |
| none | Several areas, or other docs |

- Description: English, imperative, lower case, no full stop: `feat(api): add leave approval route`.
- A breaking API change has `!` after the scope and a `BREAKING CHANGE:` footer.
- A change to `REQUIREMENT.md`, `docs/BRD.md`, `docs/NFR.md`, `docs/HLD.html` or a file in `docs/phases/` is committed together with the code change that caused it.
- Never commit secret files: tokens, keys, `.env`.

## Pull requests

- The title follows the commit format; it becomes the squash commit on `main`.
- The description says what changes and why, and links the BRD rule or ADR it implements.

## Approval

- Commit, push, open or merge a pull request only after the user approves it.
- An approval covers one action; it does not carry over to the next.
