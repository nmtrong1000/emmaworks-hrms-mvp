---
phase: 2
status: done
---

# Phase 2: User login

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Users log in with email and password, see the menu for their role and switch between Vietnamese and English.

## Scope

**In:** Cognito user pool, seeded Admin and HR users, login, logout, password rules, first-login password change, forgotten password, sign-out after 30 minutes without activity, app layout and menu by role, language switch, role checks on routes and API.

**Out:** Inviting users, changing roles, deactivating users (phase 3), screens behind the menu items (phases 3 to 10).

## Tasks

- [x] **T-2.01** `infra` Add the Cognito user pool, its web app client and the Admin, HR and Employee groups
  - Rule: ADR 0006, NFR-09, NFR-15 · Depends on: —
- [x] **T-2.02** `infra` Require a Cognito token on every API route except the health check
  - Rule: NFR-08 · Depends on: T-2.01
- [x] **T-2.03** `infra` Give the web app the user pool settings of its environment
  - Rule: ADR 0006 · Depends on: T-2.01
- [x] **T-2.04** `api` Add the role guard that reads the role from the token and rejects roles a route does not allow
  - Rule: BRD v1.3, BRD v1.4.5, NFR-08 · Depends on: —
- [x] **T-2.05** `api` Add the route that returns the logged-in user's email and role
  - Rule: BRD v1.3 · Depends on: T-2.04
- [x] **T-2.06** `web` Add the auth service: log in, set a new password, reset a forgotten password, log out, renew the token
  - Rule: BRD v1.3, ADR 0006 · Depends on: T-2.03
- [x] **T-2.07** `web` Send the token with every API request and go to login when the API rejects it
  - Rule: NFR-08 · Depends on: T-2.06
- [x] **T-2.08** `web` Build the login, set new password and forgotten password screens
  - Rule: BRD v1.3, NFR-15 · Depends on: T-2.06
- [x] **T-2.09** `web` Add route guards: open login for users not logged in, block routes the role may not open
  - Rule: BRD v1.4.5 · Depends on: T-2.06
- [x] **T-2.10** `web` Build the app layout with the side menu by role, the user's email and logout
  - Rule: BRD v1.4.5, DESIGN Layout · Depends on: T-2.05, T-2.09
- [x] **T-2.11** `web` Add the language switch and keep the chosen language in a cookie
  - Rule: BRD v1.2, NFR-22 · Depends on: T-2.10
- [x] **T-2.12** `web` Sign the user out after 30 minutes without activity
  - Rule: NFR-16 · Depends on: T-2.06
- [x] **T-2.13** `docs` Add creating the first Admin and HR users to the deploy runbook
  - Rule: BRD v1.3 · Depends on: T-2.01

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-2.01 | BRD v1.3 | A user logs in with email and password and lands on the home page; a wrong email or password shows one message that does not say which one is wrong. | HR `hr@emmaworks.store` with the right password sees the home page; with a wrong password sees "Email hoặc mật khẩu không đúng". |
| AC-2.02 | BRD v1.3, NFR-15 | On first login with a temporary password, the user must set a new password of at least 8 characters with upper case, lower case and a number before going on. | `abc12345` is refused; `Abc12345` is accepted and the user lands on the home page. |
| AC-2.03 | BRD v1.3 | A user who forgot the password gets a code by email and sets a new password with it. | Employee enters their email, receives a 6-digit code, sets `Newpass1`, then logs in with it. |
| AC-2.04 | NFR-08 | A user who is not logged in sees only the login page; after login they return to the page they opened. | Opening `/` without login shows the login page; after login, the home page opens. |
| AC-2.05 | BRD v1.3 | A user logs out from the top bar and returns to the login page; Back in the browser does not show the app again. | Admin logs out, presses Back, still sees the login page. |
| AC-2.06 | NFR-16 | A user who does nothing for 30 minutes is signed out and sees why on the login page. | HR leaves the app open at 09:00 without touching it; at 09:30 the login page says the session ended. |
| AC-2.07 | BRD v1.4.5 | The menu shows only the screens of the user's role, and the user's email and role are shown in the layout. | Admin sees "Tài khoản", "Cài đặt công ty", "Nhật ký"; Employee sees "Chấm công", "Nghỉ phép", "Hồ sơ của tôi" and no Admin items. |
| AC-2.08 | BRD v1.2, NFR-22 | The app opens in Vietnamese; the user switches to English and the choice is kept in that browser after logging out and in again. | Employee switches to English, logs out, logs in again in the same browser: the menu is in English. |

## Open questions

None.

## Decisions

- The login, set new password and forgotten password screens are our own screens in the web app. Reason: they follow our design and both languages. (Open question 1)
- Forgotten password is in phase 2; Cognito sends the code email itself until our email service comes in phase 3. Reason: users can recover access without HR or Admin; 50 emails a day is enough for under 100 users. (Open question 2)
- The chosen language is kept in a cookie in the browser. Reason: the user's choice. Emails in the recipient's language (NFR-23) need it stored on the account; that is decided with the first email in phase 3. (Open question 3)
- On a developer machine the web app logs in to the staging user pool; automated tests use test tokens and a faked Cognito, so CI needs no secret. Reason: no second user pool to deploy and keep. (Open question 4)
- The first Admin and HR users are created with AWS CLI commands in the deploy runbook; Cognito emails each a temporary password. Reason: no personal email in the repo; inviting users comes in phase 3. (Open question 5)
- Amplify keeps the login tokens in cookies, not in `localStorage`. Reason: the ID token holds the email, and the web review checklist forbids personal data in `localStorage` and `sessionStorage`. (Asked during IMPLEMENTATION)
- Amplify is loaded with a dynamic import, outside the initial bundle. Reason: with it the initial bundle was 510 kB, over the 500 kB budget; without it, 358 kB. The budget stays at 500 kB. (HUMAN REVIEW round 1)
- Menu items of later phases open an "under construction" page behind their role guard. Reason: the menu by role and the role guards can be checked now; each later phase replaces its items' routes. (HUMAN REVIEW round 1)
- The web app takes the user's role from every renewed token, and logs out a user left without exactly one role. Reason: a role changed in Cognito reaches the menu at the same time as the API (NFR-09). (HUMAN REVIEW round 1)
- Rules on which web and API modules may import each other (`eslint-plugin-boundaries`) are left to a later phase. Reason: not in the scope of phase 2. (HUMAN REVIEW round 1)

## Deviations

- Staging was deployed by hand from the `feat/user-login` branch during HUMAN REVIEW, before the merge, so login could be checked against the real user pool; the test users were created in the Cognito console. Reason: without a user pool, login could only be checked against the faked Cognito. Accepted by the user at HUMAN REVIEW round 1.
- At DEPLOY STAGING the staging Supabase project was found in Mumbai (`ap-south-1`) instead of Singapore, as runbook A3 asks. A new project was created in Singapore, the Parameter Store connection string was replaced and the Mumbai project was deleted. Reason: a region cannot be changed after a project is created, and the project held no data yet.
- Staging was deployed by the user from `main` with runbook C2, not by CI. Reason: the pipeline has no deploy job yet.

## Verification

Staging, 2026-12-03, `main` at `242fa06`: https://hrms-staging.emmaworks.store, API https://api.hrms-staging.emmaworks.store.

| Check | Result |
| --- | --- |
| E1 `GET /health` | Pass: `200`, `"status":"UP"`, database `UP` on the Singapore project |
| E2 `GET /me` without a token | Pass: `401` |
| E3 login page opens and a seeded user logs in to the home page | Pass |
| AC-2.01, AC-2.07 login and menu by role with the real user pool | Pass: checked by hand by the user with the Admin, HR and Employee users |
| AC-2.01 to AC-2.08 | Pass in the end-to-end tests against the faked Cognito (24 tests); not each checked by hand on staging |

Findings:

- Without a token, `/me` answers API Gateway's `{"message":"Unauthorized"}`, not the API's error envelope with `UNAUTHENTICATED`: the gateway authorizer rejects the request before it reaches the API. The web app reacts to the `401` status, so users are not affected. No follow-up unless the user asks for one.
