---
id: adr-0006
status: accepted
date: 2026-11-29
---

# ADR 0006: Amazon Cognito for login

## Context

Users log in with email and password only, without SSO or mandatory MFA. Admins invite users by email, give each one exactly one role and can deactivate them. A role change or a deactivation must take effect within 1 hour. Every API route requires a valid token. The API runs on Lambda behind API Gateway (ADR 0001), and the database is on Supabase (ADR 0003), which also offers its own login service.

## Decision

Use an Amazon Cognito user pool in Singapore for login. The web app gets JWTs from Cognito. API Gateway checks every request with its built-in Cognito JWT authorizer before it reaches Lambda. The user's role is a claim in the token. Access tokens last 1 hour, so a role change or a deactivation applies when the token is renewed. From Supabase, only the database is used.

## Alternatives

- **Supabase Auth:** rejected. Login would depend on the Supabase project, and the staging project on the Free plan pauses after 7 days without activity, taking login down with it. Inviting users and changing roles would go through a second vendor's admin API from Lambda. Moving off Supabase later would then mean moving both the database and the user accounts.
- **Auth0 or another hosted identity service:** rejected. It is a third vendor that processes personal data, and its free tiers have limits and branding that Cognito does not.
- **Our own login (password hashes in the database, JWTs signed by the API):** rejected. Password storage, reset emails, lockout and token signing would all become our code to secure, and every request would reach Lambda before it is rejected.

## Consequences

- Free at this size: the Lite tier covers up to 10,000 monthly active users.
- Unauthenticated requests are rejected at API Gateway, so they cost nothing in Lambda and need no code.
- The password policy (at least 8 characters with upper case, lower case and a number) is a Cognito setting, defined in CDK.
- Invitation emails are sent by the Mail Service through Amazon SES, as in HLD C1, not by Cognito: the API creates the user in Cognito with a temporary password it generates and with Cognito's own invitation email turned off. The email can then use the company's domain and the recipient's language (NFR-23), and SES is set up anyway for the other emails.
- A deactivated user can keep using a valid token for up to 1 hour. This is the accepted limit from the BRD.
- Cognito user profiles are personal data stored in Singapore (ADR 0005).
- Changing provider later is costly: Cognito does not export password hashes, so every user would have to set a new password.
- The 30-minute idle sign-out is handled by the web app; Cognito does not track idle time.
