---
id: adr-0002
status: accepted
date: 2026-11-28
---

# ADR 0002: One Lambda for the whole NestJS API

## Context

The API has five modules (Employees, Attendance, Leave, Administration, Reports) that call each other: Leave needs working days and holidays from Administration, Reports reads Attendance and Leave, and every write goes to the audit log. Traffic is low, and the team is small.

## Decision

Build the API as one NestJS application, wrapped with a Lambda adapter and deployed as a single Lambda function behind API Gateway. The scheduled jobs are a separate Lambda.

## Alternatives

- **One Lambda per module or per route:** rejected; modules call each other, so code would be shared or duplicated across functions, every function has its own cold start, and the CDK stack grows with each route.
- **Plain Express or Fastify:** rejected; NestJS gives modules, guards, validation and OpenAPI generation that a five-module API with role checks needs.

## Consequences

- The code is the same as a normal NestJS server and runs locally as one, without Lambda emulation.
- One function to deploy, monitor and roll back.
- The whole API cold-starts and scales as one unit; every module adds to the bundle and to start-up time.
- The function has one IAM role, so it holds the permissions every module needs (S3, SES, Cognito, Parameter Store).
- If one module later needs a different timeout or memory size, it must be split out into its own function.
