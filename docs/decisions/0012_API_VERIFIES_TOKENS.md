---
id: adr-0012
status: accepted
date: 2026-12-02
---

# ADR 0012: The API verifies the token itself

## Context

API Gateway checks the JWT of every request with its Cognito JWT authorizer before it reaches Lambda (ADR 0006). The API's Role Guard reads the role from the token claims. On a developer machine and in the API tests there is no API Gateway: the API runs as a plain NestJS server, and tests must not call Cognito or need secrets in CI.

## Decision

The API verifies the access token itself with `aws-jwt-verify`: signature against the user pool's public keys (JWKS), issuer, client ID, token use and expiry. It does so in every environment, including Lambda behind the authorizer. The user pool ID and client ID are environment variables. Tests give the verifier a test key set and sign their own tokens.

## Alternatives

- **Trust API Gateway and only decode the token in Lambda:** rejected. The Role Guard would run on unchecked tokens on a developer machine and in tests, and would behave differently there than on AWS.
- **Read the claims API Gateway passes in the Lambda event:** rejected for the same reason: the event exists only on AWS.

## Consequences

- The same guard code runs locally, in tests and on Lambda.
- A token is checked twice on AWS. The key set is fetched once per Lambda instance and cached, which adds a short request to a cold start (NFR-02).
- A wrong pool ID or client ID in the API's settings rejects every request, so the smoke check after a deploy catches it.
