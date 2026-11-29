---
phase: <n>
status: planned
---

<!--
How to use this template
- Copy it to docs/phases/P<n>_<NAME>.md. <NAME> is the phase name from REQUIREMENT.md, section "Plan", in UPPER_SNAKE_CASE: P4_LEAVE.md.
- Keep every section, in this order, with these headings. A section with nothing in it says "None."
- Follow the rules in each comment, then delete the comment.
- status: planned (PLANNING) → in-progress (plan approved) → done (running on staging) or stopped (stopped at HUMAN REVIEW).
- Write in English, short sentences. Name things with the BRD's words.
-->

# Phase <n>: <Name>

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

<!--
Goal: one or two sentences on what users can do when the phase is done. No technology, no file names.
Example: Employees request leave and see their real balance; HR approves or rejects requests in one place.
-->

## Scope

<!--
Filled at PLANNING.
- **In:** the deliverables of this phase from REQUIREMENT.md, comma-separated.
- **Out:** related work that belongs to another phase, each with the phase in brackets: "leave calendar (phase 5)".
-->

**In:**

**Out:**

## Tasks

<!--
Filled at PLANNING. One row per task, ordered so a task comes after the tasks it depends on.
- ID: T-<phase>.<two digits>, e.g. T-4.01. Never renumber or reuse an ID.
- App: web, api, infra, ci or docs.
- Task: one line, starts with a verb or names the thing built. One task is one piece of work that can be tested on its own.
- Rule: the requirement it implements: BRD <section>, NFR-<nn> or ADR <nnnn>; several separated by commas. "—" only for setup work.
- Depends on: task IDs, or "—".
- Status: [ ] not done, [x] done, "moved to phase <n>" when the user moves it at HUMAN REVIEW.
-->

| ID | App | Task | Rule | Depends on | Status |
| --- | --- | --- | --- | --- | --- |

## Acceptance criteria

<!--
Filled at PLANNING and approved with the plan. The phase is done when every criterion is met.
- ID: AC-<phase>.<two digits>, e.g. AC-4.01. Never renumber or reuse an ID.
- Rule: the requirement it comes from: BRD <section> or NFR-<nn>.
- Criterion: one sentence in the BRD's words on what a user can or cannot do, or what the system does. No status codes, routes or other technical terms.
- Example: one or two cases with real values: role, dates as dd/MM/yyyy, numbers, then the result.
Limits:
- At most 10 criteria. More means the phase is too big: propose a split under Open questions instead.
- One criterion per outcome a user can see; rules that lead to the same outcome share one criterion.
- No criterion for what the review checklists check on every change: role permissions from BRD 4.5, screen width, translations.
The agent writes the unit, API and end-to-end tests itself; each test name starts with the AC ID it covers.
A criterion changed after approval is listed under Deviations.
-->

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |

## Open questions

<!--
Filled at PLANNING. A numbered list. Each item: the gap or conflict found in the requirements, the question, and the recommended answer.
Format: 1. <gap>. <question>? Recommended: <answer>.
The questions are asked in at most 2 rounds. When the user answers, move the item to Decisions and delete it here. A question still open after round 2 takes its recommended answer and moves to Decisions with "(recommended answer, not confirmed)".
-->

## Decisions

<!--
Filled when the user answers an open question or decides at HUMAN REVIEW.
Format: - <decision>. Reason: <why>. (<Open question n | HUMAN REVIEW round n>)
An architecture decision also gets an ADR; link it here.
-->

## Deviations

<!--
Filled at HUMAN REVIEW and DEPLOY STAGING. Everything that ended up different from the approved plan: tasks moved or dropped, acceptance criteria changed, rules not met, smoke checks that failed on staging.
Format: - <what differs>: <why>. Accepted by the user at HUMAN REVIEW round <n>.
-->

## Verification

<!--
Filled at DEPLOY STAGING, in a docs commit to main.
- The date and the staging URL.
- Each smoke check with its result.
- Findings, with the follow-up task or phase that handles them.
-->
