# Git

Rules for writing branch names, commits and pull requests.

## Branches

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

## Pull requests

- The title follows the commit format; it becomes the squash commit on `main`.
- The description says what changes and why, and links the BRD rule or ADR it implements.
