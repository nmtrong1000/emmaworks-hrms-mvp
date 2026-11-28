---
id: adr-0004
status: accepted
date: 2026-11-28
---

# ADR 0004: Lambda outside a VPC, database reached over TLS

## Context

The database is on Supabase, outside AWS (ADR 0003). The Lambda functions also call S3, SES, Cognito and Parameter Store. Putting Lambda in a VPC would only add cost here: there is no private AWS resource to reach.

## Decision

Run the Lambda functions outside a VPC. They reach Supabase over the internet with TLS, and AWS services through their public endpoints with IAM. The database connection string is a SecureString in AWS Systems Manager Parameter Store, read when the function starts.

## Alternatives

- **Lambda in a VPC with a NAT Gateway:** rejected; the NAT Gateway alone costs more per month than the whole AWS bill in the plan.
- **Lambda in a VPC with VPC endpoints:** rejected; each interface endpoint is billed per hour, and the database is still outside AWS.
- **IP allow-listing on Supabase:** rejected; Lambda outside a VPC has no fixed IP address, and a fixed IP needs a NAT Gateway.
- **AWS Secrets Manager:** rejected; billed per secret, and its built-in rotation does not cover a Supabase database. Parameter Store standard parameters are free.

## Consequences

- No NAT Gateway, no VPC endpoints, no subnets or security groups to manage.
- The database is protected by TLS and a strong password only. A leaked connection string gives access from anywhere, so it lives only in Parameter Store and is never logged.
- Rotating the database password is manual: change it in Supabase, update Parameter Store, then redeploy or wait for new Lambda instances.
- Every query crosses the internet from AWS Singapore to Supabase Singapore; both are in the same city, so latency stays low.
