---
id: adr-0019
status: accepted
date: 2026-12-17
---

# ADR 0019: CloudWatch RUM for the errors of the web app

## Context

NFR-25 requires production problems to be visible. The API, the jobs and API Gateway write to CloudWatch, but a JavaScript error in the web app stays in the console of the user's browser. The built code is minified, so a stack trace is only useful when it is mapped back to the source. The web app handles personal data (NFR-26), and its Content Security Policy allows no scripts but its own.

## Decision

- The web app sends its unhandled errors to a CloudWatch RUM app monitor, one per environment, in the same stack.
- Only errors are sent, with the path of the page they happened on. Page loads, requests, clicks and session replays are not recorded, and no cookie is set.
- A failed API request is not sent: the API side logs it, and its URL can hold a searched name.
- The client is the npm package `@aws-rum/web-slim`, bundled with the app and loaded after it starts, so `script-src` stays `'self'`.
- The browser sends without credentials, allowed by a resource policy on the app monitor, so an error on the login page arrives too.
- Source maps are built without a reference in the code and go to a private bucket that only the app monitor reads; the public site does not serve them.
- RUM keeps the events 30 days; no copy goes to CloudWatch Logs.

## Alternatives

- **Sentry:** rejected. The best tool for grouping and reading errors, but one more third party that could receive personal data, for fewer than 100 users.
- **An API route that writes browser errors to the log:** rejected. It does not map minified code to the source, and it receives nothing while the API is down.
- **GlitchTip, self-hosted:** rejected. It needs a server and a database to run; the project has no server.
- **A Cognito identity pool for the browser's permission to send:** rejected. It hands AWS credentials to anyone who opens the site, for the same permission the resource policy gives.

## Consequences

- Anyone who reads the app monitor id in the web app can send false events. They can only add noise and cost, about 1 USD per 100,000 events.
- The app monitor id is known only after the first deploy of an environment, so reporting starts with the second build.
- The text of an error is sent as it is. Code must not put personal data in an error message.
- There is no alarm on web errors; someone has to open RUM to see them.
