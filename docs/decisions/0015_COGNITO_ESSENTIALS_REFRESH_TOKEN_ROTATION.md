---
id: adr-0015
status: accepted
date: 2026-12-04
---

# ADR 0015: Cognito Essentials plan, for refresh token rotation

## Context

The web app keeps its tokens in cookies that its own code reads (ADR 0011), so a script injected through XSS could read a refresh token and use it for up to 30 days. The Content Security Policy of the web app makes such a script unlikely; refresh token rotation limits what a stolen token is worth. Cognito rotates refresh tokens only on the Essentials and Plus feature plans; the user pool was on Lite (ADR 0006). Lite and Essentials are both free up to 10,000 monthly active users per account, and this company has fewer than 100.

## Decision

- The user pool is on the Essentials feature plan.
- The web app client rotates its refresh token: each refresh returns a new refresh token, and the one used stays valid for 10 more seconds, so a retry after a lost answer still works.
- With rotation on, the client allows no `REFRESH_TOKEN_AUTH`; the web app refreshes through `GetTokensFromRefreshToken`, which Amplify uses already.
- A rotated refresh token keeps the expiry of the first one: 30 days after login.

## Alternatives

- **Stay on Lite, without rotation:** rejected by the user. A stolen refresh token would stay usable until it expires or the user logs out.
- **Plus plan:** not needed. It adds threat protection at $0.020 per monthly active user, with no free tier.
- **Shorter refresh token validity instead:** users would log in again more often, and a stolen token would still be usable until then.

## Consequences

- Still no cost at this size; past 10,000 monthly active users, Essentials costs more per user than Lite.
- A stolen refresh token works only until one copy is refreshed: 10 seconds later the other copy is refused. If the thief refreshes first, the user's next refresh fails and the user is logged out.
- Essentials also allows email MFA, passwordless and passkey sign-in, if a later phase wants them.
