# Phase workflow

This workflow applies to every phase. Each phase's scope, tasks and acceptance criteria are in `docs/phases/`. Each task runs WRITE TESTS, IMPLEMENTATION and REFACTOR in turn, tests first. After the last task come three loops in sequence, each with its own RESOLVE FEEDBACK step: TESTING (2 rounds), SELF REVIEW by the agent (2 rounds), and HUMAN REVIEW, done part by part with no round limit.

## Diagram

```mermaid
flowchart TD
    classDef agent fill:#eef3ff,stroke:#5b7bd5,color:#1e2a4a
    classDef user fill:#fff5e1,stroke:#d9a03f,color:#4a3510
    classDef ship fill:#e8f6ec,stroke:#46a364,color:#183d24
    classDef stop fill:#fdecec,stroke:#d05252,color:#5a1a1a

    P[PLANNING] --> Q[ASK QUESTIONS<br/><i>max 40 questions</i>]
    Q -->|plan approved| D[DESIGN<br/><i>max 20 questions</i>]
    D -->|design approved| W[WRITE TESTS]
    W -->|every test fails| I[IMPLEMENTATION]
    I -->|every test passes| F[REFACTOR]
    F -->|next task| W
    F -->|every task done| T[TESTING<br/><i>max 2 rounds</i>]
    T --> R[SELF REVIEW<br/><i>max 2 rounds</i>]
    R --> H[HUMAN REVIEW]
    H -->|code part reviewed| C[CHECK AND COMMIT]
    C -->|next part| H
    H -->|docs part reviewed| PR[PULL REQUEST]
    PR -->|CI passed| ST[DEPLOY STAGING]
    ST -->|smoke checks pass| DC[DOCS COMMIT]
    DC --> Z([Phase done])
    ST -.->|smoke check fails| W
    H -.->|stop| X([Stop, no commit])

    class P,Q,D,W,I,F,T,R,C agent
    class H user
    class PR,ST,DC,Z ship
    class X stop
```

## Steps

### PLANNING

- **Work:** create a new branch from `main`; read the phase file in `docs/phases/` and the BRD rules and NFRs its scope touches; identify tasks with IDs and acceptance criteria, and list the gaps and conflicts in the requirements.
- **Output:** the draft phase execution plan, filled in the phase file in `docs/phases/`.
- **Next:** ASK QUESTIONS.

### ASK QUESTIONS

- **Work:** ask the user about each gap or conflict with the question tool, not as chat text: 4 questions a round, at most 10 rounds (40 questions). Each question asks about one thing, gives a real example and offers options to tick, with the recommended one first and marked "(Recommended)". After each round, record the answers under Decisions and update the tasks and acceptance criteria.
- **Output:** the phase execution plan with every answer applied.
- **Next:** the user approves the plan.

### DESIGN

- **Work:** copy [docs/phases/DESIGN_TEMPLATE.md](phases/DESIGN_TEMPLATE.md) to `docs/phases/PHASE_DESIGN.md` and fill it in. Ask the user about each open point of the design with the question tool: 4 questions a round, at most 5 rounds (20 questions), each with the recommended option first. Record the answers in the design. Tell the user where the design is; do not paste it into the chat.
- **Output:** the design in `docs/phases/PHASE_DESIGN.md`. Once the user approves it: update `docs/HLD.html` and the BRD as the design lists, and add the ADRs it lists in `docs/decisions/`.
- **Next:** the user approves the design.

### WRITE TESTS

- **Work:** take the next task. Before its code, write from its acceptance criteria the API tests, the end-to-end tests of its main flows, and unit tests only for the logic the design names. Write only the code the tests need to compile: routes, DTOs and empty functions. Run the tests.
- **Output:** the tests for the task.
- **Next:** every new test fails because the result is wrong, not because of an import or a compile error.

### IMPLEMENTATION

- **Work:** write the task's code, following the approved design, until its tests pass. Do not change a test file; a test that looks wrong waits: ask the user first. Code that needs a table, route, DTO, error, email, screen or AWS resource the design does not list waits: update the design and ask the user first.
- **Output:** code and migrations for the task.
- **Next:** the task's tests and those of earlier tasks pass.

### REFACTOR

- **Work:** tidy the code while the tests stay green. Add unit tests for the services, helpers and components written during IMPLEMENTATION. For each case found while coding that no test covers, add a test, break the code to see it fail, then restore the code.
- **Output:** the tidied code and the added tests.
- **Next:** every test passes: back to WRITE TESTS for the next task, or to TESTING once every task is done.

### TESTING

- **Work:** run lint, format check, type check, build, unit, API and end-to-end tests, and check every acceptance criterion of the phase, against the local stack.
- **Output:** the result of each item, with failures if any.
- **Next:** every item passes, or 2 rounds are used.

### RESOLVE FEEDBACK after TESTING

- **Work:** fix the failures from the TESTING round just run.
- **Output:** fixed code.
- **Next:** round 1: rerun TESTING. Round 2: go to SELF REVIEW and record remaining failures for HUMAN REVIEW.

### SELF REVIEW

- **Work:** the agent reviews the changes itself, without the user, against the review checklists of the apps it changes: [web](../apps/web/docs/REVIEW_CHECKLIST.md), [api](../apps/api/docs/REVIEW_CHECKLIST.md), [infra](../infra/docs/REVIEW_CHECKLIST.md).
- **Output:** a list of issues: unchecked best practices that apply and anti-patterns found.
- **Next:** an empty list means go to HUMAN REVIEW.

### RESOLVE FEEDBACK after SELF REVIEW

- **Work:** the agent fixes each issue, reruns the automated tests and checks the affected acceptance criteria.
- **Output:** fixed code, new test results.
- **Next:** round 1: review again. Round 2: go to HUMAN REVIEW.

### HUMAN REVIEW

- **Work:** the user reviews the changes in five parts, in this order: database (`schema.prisma`, migrations, seed), api, infra, web, docs. A part with no changes is skipped. For each part, present it per section "HUMAN REVIEW content", then only answer and fix until the user says the part is reviewed. Do not ask whether to commit.
- **Output:** each part reviewed by the user.
- **Next:** the user asks for changes: RESOLVE FEEDBACK. The user says a code part (database, api, infra, web) is reviewed: CHECK AND COMMIT. The user says the docs part is reviewed: PULL REQUEST; the docs stay uncommitted until DOCS COMMIT. At any point the user may move the rest to a later phase or stop the phase.

### RESOLVE FEEDBACK after HUMAN REVIEW

- **Work:** fix per the user's request. Do not run lint, format, type check, build or tests.
- **Output:** fixed code.
- **Next:** back to HUMAN REVIEW of the same part.

### CHECK AND COMMIT

- **Work:** run lint, format check, type check, build and the tests of the part's app (database and api: api; infra; web), fix what fails, then commit only the part's files per [docs/conventions/GIT.md](./conventions/GIT.md). The user saying the part is reviewed approves this commit.
- **Output:** one commit for the part.
- **Next:** the next part's HUMAN REVIEW.

### PULL REQUEST

- **Work:** push the code commits and open a pull request per [docs/conventions/GIT.md](./conventions/GIT.md); wait for CI to pass.
- **Output:** an open pull request with CI passing.
- **Next:** DEPLOY STAGING.

### DEPLOY STAGING

- **Work:** the user deploys the phase branch to staging by hand. The agent then runs a smoke check for each acceptance criterion on staging and records the results under Verification in the phase file.
- **Output:** the phase running on staging; Verification filled in for staging.
- **Next:** every smoke check passes: set the phase file's status to done, empty `docs/phases/PHASE_DESIGN.md` and go to DOCS COMMIT. A check fails: record it under Deviations and go back to WRITE TESTS on the same branch, starting with a test that reproduces it; PLANNING and DESIGN are skipped.

### DOCS COMMIT

- **Work:** run the format check, commit every doc changed in the phase (the phase file, BRD, NFR, HLD, ADRs, conventions, README) in one `docs` commit on the phase branch and push it, then merge the pull request into `main` without waiting for CI: the code already passed CI and staging.
- **Output:** the whole phase, code and docs, merged into `origin/main`.
- **Next:** the phase is done.

## Counting rounds

- A round is one run of the main step (TESTING or SELF REVIEW) plus one RESOLVE FEEDBACK after it. The loop ends early when the main step has nothing left to fix.
- RESOLVE FEEDBACK after TESTING or SELF REVIEW reruns the related tests to confirm the fix; that rerun does not count as a new round. HUMAN REVIEW has no rounds.
- No extra loops once the rounds are used. Remaining failures or issues are not dropped: the agent lists them in HUMAN REVIEW for the user to decide.

## HUMAN REVIEW content

The agent sends one message per part, in this form. A section with nothing in it says "None." The user checklist leaves out what the agent has fully checked itself; the user should never have to ask how to test.

````markdown
## HUMAN REVIEW: Phase <n>, <database | api | infra | web | docs>

### Changes
- T-<n>.<nn> <what changed>; database: migrations <names>; api: `openapi.json` routes added or changed

### Test results
- Automated, from TESTING: <app> <passed>/<total>
- AC-<n>.<nn>: pass | fail. Evidence: <log, API response or screenshot>

### Fixed in TESTING and SELF REVIEW
- <failure or issue>: <fix>

### Still open
- <failure not fixed, known limitation or deviation from the plan>

### User checklist
1. Where: <local URL>, logged in as <role>
   Do: <clicks or commands, in order>
   Expect: <result>

### Planned commit
- `<type>(<scope>): <description>`
````
