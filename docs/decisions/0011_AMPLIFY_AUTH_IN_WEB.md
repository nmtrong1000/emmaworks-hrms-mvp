---
id: adr-0011
status: accepted
date: 2026-12-02
---

# ADR 0011: Amplify Auth for login in the web app

## Context

Users log in to a Cognito user pool (ADR 0006) from our own login screens in the Angular web app (ADR 0008). The web app has to log in with email and password, make a user with a temporary password set a new one, reset a forgotten password with a code sent by email, renew tokens before they expire, keep them between page loads and sign out. The web app sends the access token to the API with every request.

## Decision

The web app uses the Auth category of `aws-amplify` v6, imported from `aws-amplify/auth` only. The Auth Service in `core/` is the only code that calls it; features read the user and the role from the Auth Service. Amplify keeps the tokens in cookies (`CookieStorage`, `Secure`, `SameSite=Strict`), not in `localStorage`, because the ID token holds the user's email. The user pool ID and app client ID are build-time settings in the environment files.

## Alternatives

- **`amazon-cognito-identity-js`:** rejected. It is in maintenance only; AWS moved its features into Amplify v6.
- **Calling the Cognito API directly:** rejected. The SRP login, the challenge flow, token renewal and token storage would all become our code to secure.
- **Cognito managed login pages:** rejected at phase 2 planning. They do not follow our design and are hard to translate.

## Consequences

- Login, new password, forgotten password and token renewal need no hand-written protocol code.
- The library adds to the first load of the web app; only the auth functions are imported to keep it small (NFR-04).
- The token cookies can be read by the page's scripts, as `localStorage` could, so a script injected into the page could read them. Angular's escaping of page content is the protection against injected scripts. The cookies are sent only to the web app's own host, which serves static files.
- Automated tests fake the Cognito responses; Amplify is never called against a real user pool in CI.
