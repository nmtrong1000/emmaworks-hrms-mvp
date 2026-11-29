# Phase workflow

This workflow applies to every phase listed in [REQUIREMENT.md](../REQUIREMENT.md), section "Plan". Each phase's scope and tasks are in `docs/phases/`. After IMPLEMENTATION come three loops in sequence, each with its own RESOLVE FEEDBACK step and a maximum number of rounds: TESTING (2 rounds), REVIEW done by the agent itself (2 rounds), HUMAN REVIEW (2 rounds).

## Diagram

```mermaid
flowchart TD
    subgraph LP[PLANNING loop, max 2 rounds]
        P[PLANNING] -->|Open questions| Q[ASK QUESTIONS]
        Q -->|Round 1| P
    end
    P -->|User approves the plan| D[DESIGN]
    Q -->|After round 2| P
    D --> I[IMPLEMENTATION]
    I --> T

    subgraph LT[TESTING loop, max 2 rounds]
        T[TESTING] -->|Failures| RT[RESOLVE FEEDBACK<br/>fix test failures]
        RT -->|Round 1| T
    end
    T -->|All pass| R
    RT -->|After round 2, remaining failures<br/>go into HUMAN REVIEW| R

    subgraph LR[REVIEW loop, by the agent, max 2 rounds]
        R[REVIEW] -->|Issues| RR[RESOLVE FEEDBACK<br/>fix review issues]
        RR -->|Round 1| R
    end
    R -->|No issues left| H
    RR -->|After round 2| H

    subgraph LH[HUMAN REVIEW loop, max 2 rounds]
        H[HUMAN REVIEW<br/>with test checklist] -->|User asks for changes,<br/>rounds left| RH[RESOLVE FEEDBACK<br/>fix per user]
        RH --> H
    end
    H -->|User approves| C[COMMIT]
    C --> S[DEPLOY STAGING]
    S -->|Smoke checks pass| Z[Phase done]
    S -->|Smoke checks fail:<br/>fix on a new branch| I
    H -->|2 rounds of fixes,<br/>user still not approving| U{User decides}
    U -->|Approve| C
    U -->|Move the rest to a later phase| C
    U -->|Stop the phase| X[Stop, no commit]
```

## Steps

### PLANNING

- **Work:** create a new branch from `main`; read the phase's deliverables in `REQUIREMENT.md`, the BRD rules and NFRs they touch, and the phase file in `docs/phases/` if it exists; identify scope, tasks with IDs and open questions. Ask the open questions in at most 2 rounds; a question still open after round 2 takes its recommended answer, recorded under Decisions.
- **Output:** the phase execution plan, saved as the phase file in `docs/phases/`.
- **Next:** the user approves the plan.

### DESIGN

- **Work:** design the API routes, DTOs, Prisma schema changes, screens and flows for the phase.
- **Output:** the design; update `docs/HLD.html` when the architecture changes, add an ADR in `docs/decisions/` for a new decision, and follow `apps/web/docs/DESIGN.md` for screens.
- **Next:** the design matches the approved plan.

### IMPLEMENTATION

- **Work:** write code by task ID.
- **Output:** code, migrations and tests for the phase.
- **Next:** every task of the phase is done.

### TESTING

- **Work:** run lint, format check, type check, build, unit, API and end-to-end tests, and check every acceptance criterion of the phase, against the local stack.
- **Output:** the result of each item, with failures if any.
- **Next:** every item passes, or 2 rounds are used.

### RESOLVE FEEDBACK after TESTING

- **Work:** fix the failures from the TESTING round just run.
- **Output:** fixed code.
- **Next:** round 1: rerun TESTING. Round 2: go to REVIEW and record remaining failures for HUMAN REVIEW.

### REVIEW

- **Work:** the agent reviews the changes itself, without the user, against the review checklists of the apps it changes: [web](../apps/web/docs/REVIEW_CHECKLIST.md), [api](../apps/api/docs/REVIEW_CHECKLIST.md), [infra](../infra/docs/REVIEW_CHECKLIST.md).
- **Output:** a list of issues: unchecked best practices that apply and anti-patterns found.
- **Next:** an empty list means go to HUMAN REVIEW.

### RESOLVE FEEDBACK after REVIEW

- **Work:** the agent fixes each issue, reruns the automated tests and checks the affected acceptance criteria.
- **Output:** fixed code, new test results.
- **Next:** round 1: review again. Round 2: go to HUMAN REVIEW.

### HUMAN REVIEW

- **Work:** present to the user per section "HUMAN REVIEW content".
- **Output:** the user's decision.
- **Next:** the user approves: go to COMMIT. The user asks for changes: go to RESOLVE FEEDBACK.

### RESOLVE FEEDBACK after HUMAN REVIEW

- **Work:** fix per the user's request, rerun related tests, present again.
- **Output:** fixed code, new test results.
- **Next:** back to HUMAN REVIEW. After 2 rounds of fixes without approval, the user decides: approve, move the rest to a later phase, or stop the phase.

### COMMIT

- **Work:** commit, push and open a pull request per [docs/conventions/GIT.md](./conventions/GIT.md); merge it into `main` once CI passes.
- **Output:** the phase merged into `origin/main`.
- **Next:** CI starts DEPLOY STAGING.

### DEPLOY STAGING

- **Work:** CI runs the migrations and deploys to staging. The agent then runs a smoke check for each acceptance criterion on staging and records the results under Verification in the phase file.
- **Output:** the phase running on staging; Verification filled in for staging.
- **Next:** every smoke check passes: the phase is done. A check fails: record it under Deviations, create a new branch from `main` and go back to IMPLEMENTATION; PLANNING and DESIGN are skipped.

## Counting rounds

- A round is one run of the main step (TESTING, REVIEW or HUMAN REVIEW) plus one RESOLVE FEEDBACK after it. The loop ends early when the main step has nothing left to fix.
- Every RESOLVE FEEDBACK reruns the related tests to confirm the fix; that rerun does not count as a new round.
- No extra loops once the rounds are used. Remaining failures or issues are not dropped: the agent lists them in HUMAN REVIEW for the user to decide.

## HUMAN REVIEW content

The agent sends one message in this form. A section with nothing in it says "None." The user checklist leaves out what the agent has fully checked itself; the user should never have to ask how to test.

````markdown
## HUMAN REVIEW: Phase <n>, round <n>

### Changes
- `web`: T-<n>.<nn> <what changed>
- `api`: T-<n>.<nn> <what changed>; migrations: <names>; `openapi.json`: <routes added or changed>
- `infra`: T-<n>.<nn> <what changed>

### Test results
- Automated: web <passed>/<total>, api <passed>/<total>, infra <passed>/<total>
- AC-<n>.<nn>: pass | fail. Evidence: <log, API response or screenshot>

### Fixed in TESTING and REVIEW
- <failure or issue>: <fix>

### Still open
- <failure not fixed, known limitation or deviation from the plan>

### User checklist
1. Where: <local URL>, logged in as <role>
   Do: <clicks or commands, in order>
   Expect: <result>

### Planned commits
- `<type>(<scope>): <description>`
- Pull request: `<title>`
````
