---
id: adr-0009
status: accepted
date: 2026-11-29
---

# ADR 0009: AWS CDK for infrastructure as code

## Context

The AWS part of the system is API Gateway, two Lambda functions, Cognito, S3, CloudFront, SES, EventBridge Scheduler, Parameter Store and CloudWatch alarms, in two environments (staging and production) in Singapore (ADR 0005). CI deploys staging first, then production. The web app and the API are written in TypeScript. The Supabase projects are outside AWS.

## Decision

Define all AWS resources with AWS CDK in TypeScript, in `infra/`, deployed through CloudFormation from GitHub Actions. Staging and production are separate stacks built from the same code with different settings.

## Alternatives

- **Terraform:** rejected. A second language (HCL) for the team, and the state file needs its own storage and locking. Its advantage is managing other vendors, which here would only be Supabase.
- **AWS SAM:** rejected. Good for Lambda and API Gateway, but CloudFront, Cognito and alarms are written as long CloudFormation YAML with little reuse between environments.
- **SST:** rejected. A good developer experience for serverless, but another tool between us and AWS, with its own state and release cycle.
- **Serverless Framework:** rejected. YAML-based, and version 4 requires a paid license for organisations above a revenue threshold.

## Consequences

- The infrastructure is in the same language as the application, with types and autocompletion, and shares the repository's lint and test setup.
- AWS keeps the state in CloudFormation; there is no state file to store or lock, and the tool is free.
- Each AWS account and region must be bootstrapped once with `cdk bootstrap` before the first deploy.
- A failed deploy rolls back automatically, but CloudFormation deploys are slower than direct API calls, often a few minutes.
- Changes made by hand in the AWS console drift from the code; the console is for reading, and every change goes through CDK.
- The Supabase projects and their settings are not managed by CDK. They are created and changed in the Supabase dashboard, and their connection strings are put into Parameter Store by hand.
