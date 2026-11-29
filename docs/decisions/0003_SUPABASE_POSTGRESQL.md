---
id: adr-0003
status: accepted
date: 2026-11-28
---

# ADR 0003: Supabase PostgreSQL as the database

## Context

HR data is relational: employees belong to departments, attendance and leave belong to employees, and the monthly timesheet joins attendance, leave and holidays. The database is the only part of the system that must run all the time, so it sets the fixed monthly cost. Losing contracts, leave balances or attendance records is not acceptable.

## Decision

Use managed PostgreSQL on Supabase, Singapore region. Only the database is used from Supabase; login stays on Cognito and files stay on S3. Lambda connects through Supabase's Supavisor pooler in transaction mode (port 6543); migrations use the direct connection (port 5432). Development runs on the Free plan; production moves to the Pro plan at go-live, in the same project, without data migration.

## Alternatives

- **Amazon RDS for PostgreSQL:** rejected; needs a VPC, so Lambda would need a NAT Gateway or VPC endpoints to reach S3, SES and Cognito, which costs more than the database itself.
- **Aurora Serverless v2:** rejected; also needs a VPC, and when it pauses to save cost the first query waits for it to resume.
- **DynamoDB:** rejected; no VPC and pay per request, but the monthly timesheet and reports are joins and aggregations that fit SQL much better.

## Consequences

- About 25 USD / month for the Pro plan, about 80% of the production bill. The spend cap stays on, so the bill cannot go above the plan price.
- Daily backups kept for 7 days; point-in-time recovery is a paid add-on and is not included. A backup restore is tested before go-live.
- The staging project stays on the Free plan, has no backups and pauses after 7 days without activity.
- The database is outside AWS and reached over the internet (see ADR 0004).
- Supabase becomes a processor of employee personal data; its data processing agreement must be accepted before go-live (see ADR 0005).
