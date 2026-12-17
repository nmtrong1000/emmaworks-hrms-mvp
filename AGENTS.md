# Emmaworks HRMS

HR management for one company in Vietnam with fewer than 100 employees: employees, attendance, leave. pnpm workspace with `apps/web` (Angular), `apps/api` (NestJS on AWS Lambda) and `infra` (AWS CDK).

## Where things are

| Need | Read |
| --- | --- |
| Tech stack and cost | [README.md](README.md) |
| Business rules, roles, permissions | [docs/BRD.md](docs/BRD.md) |
| Non-functional targets | [docs/NFR.md](docs/NFR.md) |
| Architecture: containers and components | [docs/HLD.html](docs/HLD.html) |
| Why a technology or design was chosen | [docs/decisions/](docs/decisions/) |
| Which folder a file goes in | [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) |
| Run, test and build on a developer machine | [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md) |
| Deploy the app | [docs/DEPLOY_RUNBOOK.md](docs/DEPLOY_RUNBOOK.md) |
| Names, API design, database, logging, i18n, git, comments | [docs/conventions/](docs/conventions/) |
| How the web app looks | [apps/web/docs/DESIGN.md](apps/web/docs/DESIGN.md) |
| What a review checks | [web](apps/web/docs/REVIEW_CHECKLIST.md), [api](apps/api/docs/REVIEW_CHECKLIST.md), [infra](infra/docs/REVIEW_CHECKLIST.md) review checklists |
| How a phase runs, step by step | [docs/WORKFLOW.md](docs/WORKFLOW.md) |
| Scope, tasks and acceptance criteria of a phase | `docs/phases/P<n>_<NAME>.md`, made from [docs/phases/PHASE_TEMPLATE.md](docs/phases/PHASE_TEMPLATE.md) |

Read only the files the task needs. When two files disagree, say so instead of picking one.

## How to work

- Before any phase work, read [docs/WORKFLOW.md](docs/WORKFLOW.md) in full and follow it from PLANNING to DEPLOY STAGING.
- Branches, commits, pull requests and approvals follow [docs/conventions/GIT.md](docs/conventions/GIT.md).
- Never ask the user whether to commit, push, or open or merge a pull request, and do not report what is uncommitted: the user watches the git tree and says when to do it.
- Change only what the user asked for. Point out other problems you find; do not fix them unasked.
- A technology choice (database, auth, region, ORM, encryption and the like) gets an ADR in [docs/decisions/](docs/decisions/). A design change the HLD already shows (a module, an arrow, an event) gets none.
- Edit the HLD, the BRD or an ADR, or add an AWS resource, only when the user asks for it or the approved design lists it.
- `docs/HLD.html` stays at the most general level: no ADR or BRD citations, no field names.
- Each fact lives in one file. When a fact moves, delete it from the old file; link to it only where the reader needs it. Convention files say what to name, which rule to follow and where to put it, not how the technology works.
- Docs cite a BRD rule with its version: `BRD v1.4.5` is section 4.5 of version 1. Phase files trace rules to tasks.

## Writing

- Reply to the user in Vietnamese, short and direct; answer the question asked.
- Docs, code, commit messages and comments are in English.
- Markdown file names are UPPER_SNAKE_CASE; other files and folders are kebab-case ([docs/conventions/NAMING.md](docs/conventions/NAMING.md)).

## Blocked commands

- Never run the `aws` CLI. To check an AWS resource, tell the user what to look at in the AWS console.
- If a command cannot run because of environment access, network, DNS, credentials, or an unavailable tool, say so plainly and ask the user to run the exact command or provide the specific access needed.
- Do not send the user through speculative settings changes, mirrors, or workarounds. Do not claim a permission change will fix a failure unless the failure confirms that.
- After a failed attempt, report the concrete error and stop retrying unless a clear, safe diagnostic step can distinguish the cause.
