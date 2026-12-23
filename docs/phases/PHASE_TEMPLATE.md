---
phase: <n>
status: planned
---

<!--
How to use this template
- Copy it to docs/phases/P<n>_<NAME>.md. <NAME> names the one feature the phase builds, in UPPER_SNAKE_CASE, without "AND": P7_LEAVE_REQUESTS.md.
- Keep every section, in this order, with these headings. A section with nothing in it says "None."
- Follow the rules in each comment, then delete the comment.
- status: planned (PLANNING) → in-progress (plan approved) → done (running on staging) or stopped (stopped at HUMAN REVIEW).
- Write in English, short sentences. Name things with the BRD's words.
-->

# Phase <n>: <Name>

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

<!--
Filled at PLANNING. Why the phase exists and what it changes. One sentence for each question, at most 60 words together:
1. What is the problem today?
2. Who can do what once the phase is done?
3. Which current way of working changes? Leave it out when none does.
No list of features (In Scope), no detailed rules (tasks and acceptance criteria), no technology.
Example: Today employees ask for leave by chat, and HR counts the remaining days by hand. This phase lets employees request leave and see their real balance, and HR approve or reject in one place. Requests by chat are no longer accepted.
-->

## In Scope

<!--
Filled at PLANNING. What this phase builds, in the BRD's words.
- One bullet per item, at most 12 words, at most 12 bullets. Name the thing; the rules go in the tasks and the acceptance criteria.
Example:
- Leave requests with approval by HR
- Leave types, set by Admin
-->

-

## Out of Scope

<!--
Filled at PLANNING. Related work a reader could expect here but this phase does not build.
- Same limits as In Scope. Never cite another phase by number, here or in any other section: "Leave calendar", not "Leave calendar (phase 8)".
-->

-

## Tasks

<!--
Filled at PLANNING. Five subsections, always in this order; one without tasks says "None." CI work goes under Infra.
- [ ] **T-<phase>.<nn>**: <description>
  - Rule: <rule> · Depends on: <task IDs or —>
- Checkbox: [ ] not done, [x] done.
- ID: T-<phase>.<two digits>, e.g. T-4.01, numbered from top to bottom across the five subsections. Once the plan is approved, never renumber or reuse an ID; a task added later takes the next free number.
- Order of work: a task starts when the tasks it depends on are done, whatever its number.
- Rule: the requirement it implements: BRD v<version>.<section>, NFR-<nn> or ADR <nnnn>; several separated by commas. "—" only for setup work.
- A task the user moves at HUMAN REVIEW keeps its lines and gets one more: "- Moved to phase <n>".

Description: two sentences, at most 40 words together.
1. What to build: a verb and the exact thing (the data, the action, the screen by its name in the app, the email, the document section).
2. How it behaves when done: who can do what, what happens, and what is refused.
- One task is one piece of work that can be tested on its own.
- Do not write "support", "handle", "improve", "update" or "apply the rules" without saying what changes.
- No file, class or route names: those are chosen at DESIGN.
Check: a reader who has not opened the BRD can say what will be different when the task is done.
Bad: Apply the approval rules by the role of the requester.
Good: Check the requester's role when a request is approved or rejected. HR can decide only Employees' requests; a Manager can decide anyone's, their own included.
-->

### Database

- [ ] **T-<phase>.01**: <description>
  - Rule: <rule> · Depends on: —

### API

### Web

### Infra

### Docs

## Acceptance criteria

<!--
Filled at PLANNING and approved with the plan. The phase is done when every criterion passes. One subsection per criterion.
- ID: AC-<phase>.<two digits>, e.g. AC-4.01. Never renumber or reuse an ID.
- Definition: one sentence, at most 30 words: who can or cannot do what, or what the system does. BRD words; no status codes, routes or other technical terms.
- Rule: the requirement it comes from: BRD v<version>.<section> or NFR-<nn>.
- Example: one to four cases. A criterion that needs more holds several rules: split it into two criteria. Each case is a test that a person can do by hand:
  - Given: the data that must exist first: people with their role, dates as yyyy-MM-dd, numbers.
  - When: who does what, on which screen, with the button or menu name as in the app.
  - Then: what they see or what is saved, with the exact value. Never "works", "correctly" or "is handled".
  - A criterion that limits something has at least one allowed case and one refused case. A refused case says what the user sees: no button, or the message.
Check: a tester who has only this criterion can run every case and say pass or fail without asking a question.
Limits:
- At most 15 criteria. More means the phase is too big: propose a split at ASK QUESTIONS instead.
- One criterion per outcome a user can see; rules that lead to the same outcome share one criterion.
- No criterion for what the review checklists check on every change: role permissions from BRD v1.4.5, screen width, translations.
The agent writes the unit, API and end-to-end tests itself; the outer `describe` of each test starts with the AC ID it covers.
A criterion the user changes after approval is edited here, and the reason goes under Decisions.
Example:
### AC-7.03

- **Definition**: An employee cannot request more annual leave than their remaining balance.
- **Rule**: BRD v1.5.4
- **Example**:
  - Given An has 2 days left, when he requests annual leave from 2027-03-01 to 2027-03-02 under "Nghỉ phép", then the request is listed as "Chờ duyệt".
  - Given An has 2 days left, when he requests 2027-03-01 to 2027-03-03, then he sees "Số ngày nghỉ vượt quá số phép năm còn lại." and no request is listed.
-->

### AC-<phase>.01

- **Definition**: <who can or cannot do what>
- **Rule**: <rule>
- **Example**:
  - Given <data>, when <who does what, where>, then <exact result>.

## Decisions

<!--
Filled when the user decides something, at any step.
Format: - <decision>. Reason: <why>.
Leave the reason out when there is none to give; never write "the user's choice".
Do not write in which step or round it was decided.
An architecture decision also gets an ADR; link it here.
-->

## Verification

<!--
Filled at DEPLOY STAGING, from the checks on staging. Only this table, one row per acceptance criterion, in order.
- Status: ✅ pass or ❌ fail. A criterion that failed and passes after the fix becomes ✅.
- Result: one line, at most 20 words: what was seen, not "as expected". Name each case that was not checked on staging.
-->

| AC | Status | Result |
| --- | :---: | --- |
