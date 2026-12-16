# Review checklist

## Project

### Best practices

- [ ] New files are in the folder that `docs/PROJECT_STRUCTURE.md` gives them.
- [ ] Comments follow `docs/conventions/COMMENTS.md`.
- [ ] Stack, construct and resource names and tags follow `docs/conventions/NAMING.md`.
- [ ] Function and method names start with a verb, except the cases `docs/conventions/NAMING.md` lists.
- [ ] Functions, constants and types come before classes.
- [ ] Every resource belongs to a container in the HLD C2; a resource the HLD does not show comes with an HLD update.
- [ ] Staging and production are built from the same stack class; they differ only in the settings passed to it.
- [ ] Every stack is deployed to `ap-southeast-1`.
- [ ] Resources that hold data (S3 buckets, the Cognito user pool) use `RemovalPolicy.RETAIN` in production.
- [ ] S3 buckets block public access, enforce SSL and are encrypted.
- [ ] The web bucket is read only by CloudFront, through Origin Access Control.
- [ ] Every API Gateway route uses the Cognito JWT authorizer.
- [ ] Permissions are given with the construct `grant*` methods, limited to the resources the function uses.
- [ ] Every Lambda function sets its memory, timeout and log retention.
- [ ] EventBridge Scheduler schedules use the Asia/Ho_Chi_Minh time zone.
- [ ] Secrets are SecureString parameters created outside CDK; stacks pass only the parameter name.
- [ ] The `cdk diff` output is in the pull request, and any resource it replaces or deletes is called out.

### Anti-patterns

- DON'T rename the construct id of a resource that holds data; CloudFormation replaces it.
- DON'T put a Lambda function in a VPC (ADR 0004).
- DON'T hard-code account ids or ARNs.
- DON'T put secret values in code, `cdk.json` or Lambda environment variables.
- DON'T use `*` for IAM actions or resources.
- DON'T add AWS Budgets, cost alerts or CloudWatch alarms: the accounts have budgets set outside this repo.
- DON'T create or change resources by hand in the AWS console.

## Testing

### Best practices

- [ ] Stack tests check the properties that protect data and access with CDK assertions: removal policies, public access blocks, the authorizer on routes.

### Anti-patterns

- DON'T use full-template snapshot tests.
