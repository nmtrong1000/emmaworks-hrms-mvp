---
id: adr-0001
status: accepted
date: 2026-11-28
---

# ADR 0001: Serverless on AWS Lambda and API Gateway

## Context

Emmaworks serves one company with fewer than 100 employees: about 110,000 API requests per month, almost all during working hours, and close to zero at night, on weekends and on public holidays. The company wants the lowest possible fixed cost and no server to patch or monitor.

## Decision

Run the API and the scheduled jobs on AWS Lambda, called through Amazon API Gateway (HTTP API). Nothing runs all day; the company pays per request.

## Alternatives

- **ECS Fargate:** rejected; an always-on task plus an Application Load Balancer costs more each month than the whole AWS part of the plan, for a load that is idle most of the day.
- **App Runner:** rejected; still charges for provisioned instances while idle.
- **EC2:** rejected; a server to patch, monitor and keep running.

## Consequences

- At this load Lambda stays within the free tier and API Gateway costs about 1 USD / month; the database is the only fixed cost.
- Ten times more requests would add only about 2–3 USD / month.
- After a quiet period the first request can take 1–2 s while Lambda starts NestJS. The bundle is kept small with esbuild.
- Hard limits shape the design: API Gateway times out after 30 s and Lambda accepts up to 6 MB per request, so files go straight to S3 and the monthly Excel export is built once and downloaded from S3.
- Lambda instances are short-lived and many, so database connections must go through a pooler (see ADR 0003).
