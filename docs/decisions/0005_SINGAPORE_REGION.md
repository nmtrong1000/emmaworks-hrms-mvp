---
id: adr-0005
status: accepted
date: 2026-11-28
---

# ADR 0005: Host in Singapore (AWS ap-southeast-1 and Supabase Singapore)

## Context

The company and every user are in Vietnam. The system stores employees' personal data: contacts, ID copies, contracts, attendance and leave. Vietnam's Decree 13/2023 and the Personal Data Protection Law 2026 apply. The chosen services (Lambda, API Gateway, Cognito, SES, Supabase) must all be available in the region, and the AWS services and the database should be close to each other.

## Decision

Run every AWS service in Asia Pacific (Singapore), `ap-southeast-1`, and the Supabase projects in Singapore.

## Alternatives

- **Hosting inside Vietnam:** rejected; AWS has no full region in Vietnam and Supabase has no Vietnamese region, so the serverless AWS and Supabase architecture would have to be replaced by self-managed servers.
- **Another AWS region (Tokyo, Sydney, Mumbai):** rejected; farther from users, and the data still leaves Vietnam.

## Consequences

- Low latency from Vietnam, and AWS and Supabase in the same city.
- Employee personal data is transferred abroad. Before go-live the company must prepare the impact assessment for transferring personal data abroad, inform employees how their data is processed, and accept the data processing terms of Supabase and AWS.
- Every store of personal data is in Singapore: the database, S3 documents and Cognito user profiles.
- If the law later requires the data to stay in Vietnam, the hosting decision must be revisited as a whole.
