# Deploy runbook

How to deploy Emmaworks to staging from a developer machine. CI checks every change but does not deploy.

## What gets deployed

| Part | Where | Address |
| --- | --- | --- |
| Web app (Angular build) | S3 + CloudFront | `https://hrms-staging.emmaworks.store` |
| API (NestJS) | API Gateway + Lambda, `ap-southeast-1` | `https://api.hrms-staging.emmaworks.store` |
| Login | Cognito user pool, `ap-southeast-1` | Used by the web app |
| Database | Supabase project `emmaworks-staging`, Singapore | Reached by the API only |

AWS resources are in two CDK stacks:

| Stack | Region | Holds |
| --- | --- | --- |
| `Emmaworks-Staging-Certificate` | `us-east-1` | HTTPS certificate of the web app (CloudFront only uses certificates from `us-east-1`) |
| `Emmaworks-Staging` | `ap-southeast-1` | Everything else, including the API's certificate |

The DNS of `emmaworks.store` is at GoDaddy. Staging adds four CNAME records there; the main site at `emmaworks.store` does not change.

## Needs

- Node.js 24 or later and pnpm (`corepack enable`).
- AWS CLI v2 (`brew install awscli`; `aws --version` prints `aws-cli/2.x`).
- Access to an AWS user that can manage IAM users, to create the deploy user once.
- Access to the Supabase organisation.
- Access to the DNS of `emmaworks.store` in GoDaddy.

Every `aws` and `cdk` command here takes `--profile <profile name>`: replace it with the name of the AWS CLI profile from step A2. Replace `<account-id>` with the 12-digit AWS account ID.

## A. One-time setup

Do these once per AWS account, in order.

### A1. Create the deploy user

In the AWS console → **IAM** → **Policies** → **Create policy** → **JSON**, paste the policy below with `<account-id>` replaced, and name it `EmmaworksDeploy`. Then **IAM** → **Users** → **Create user**, without console access, and attach `EmmaworksDeploy` to it.

The policy allows exactly the commands in this runbook: bootstrap CDK, deploy through the CDK roles, write the connection string, read the certificate records and stack outputs, read the API logs, restart the API function, and create users. User pool IDs are made by AWS when the pool is created, so `CreateUsers` covers every user pool of the account in `ap-southeast-1`. The resources themselves are created by CloudFormation through the CDK roles, not by this user.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "Bootstrap",
      "Effect": "Allow",
      "Action": ["cloudformation:*", "ecr:*", "s3:*"],
      "Resource": [
        "arn:aws:cloudformation:*:*:stack/CDKToolkit/*",
        "arn:aws:ecr:*:*:repository/cdk-hnb659fds-*",
        "arn:aws:s3:::cdk-hnb659fds-*"
      ]
    },
    {
      "Sid": "BootstrapRoles",
      "Effect": "Allow",
      "Action": [
        "iam:CreateRole",
        "iam:DeleteRole",
        "iam:GetRole",
        "iam:TagRole",
        "iam:UntagRole",
        "iam:UpdateAssumeRolePolicy",
        "iam:PutRolePolicy",
        "iam:DeleteRolePolicy",
        "iam:GetRolePolicy",
        "iam:AttachRolePolicy",
        "iam:DetachRolePolicy",
        "iam:PassRole"
      ],
      "Resource": "arn:aws:iam::<account-id>:role/cdk-hnb659fds-*"
    },
    {
      "Sid": "BootstrapVersion",
      "Effect": "Allow",
      "Action": ["ssm:GetParameter", "ssm:PutParameter", "ssm:DeleteParameter"],
      "Resource": "arn:aws:ssm:*:*:parameter/cdk-bootstrap/*"
    },
    {
      "Sid": "Deploy",
      "Effect": "Allow",
      "Action": "sts:AssumeRole",
      "Resource": "arn:aws:iam::<account-id>:role/cdk-hnb659fds-*"
    },
    {
      "Sid": "DatabaseUrlParameter",
      "Effect": "Allow",
      "Action": ["ssm:PutParameter", "ssm:GetParameter"],
      "Resource": "arn:aws:ssm:ap-southeast-1:*:parameter/emmaworks/staging/*"
    },
    {
      "Sid": "CertificateRecordsAndOutputs",
      "Effect": "Allow",
      "Action": ["acm:ListCertificates", "acm:DescribeCertificate", "cloudformation:DescribeStacks"],
      "Resource": "*"
    },
    {
      "Sid": "ReadApiLogs",
      "Effect": "Allow",
      "Action": [
        "logs:DescribeLogGroups",
        "logs:DescribeLogStreams",
        "logs:FilterLogEvents",
        "logs:GetLogEvents",
        "logs:StartLiveTail"
      ],
      "Resource": "*"
    },
    {
      "Sid": "FindApiFunction",
      "Effect": "Allow",
      "Action": "lambda:ListFunctions",
      "Resource": "*"
    },
    {
      "Sid": "RestartApiFunction",
      "Effect": "Allow",
      "Action": ["lambda:GetFunctionConfiguration", "lambda:UpdateFunctionConfiguration"],
      "Resource": "arn:aws:lambda:ap-southeast-1:<account-id>:function:Emmaworks-Staging-*"
    },
    {
      "Sid": "CreateUsers",
      "Effect": "Allow",
      "Action": [
        "cognito-idp:AdminCreateUser",
        "cognito-idp:AdminAddUserToGroup",
        "cognito-idp:AdminListGroupsForUser",
        "cognito-idp:AdminGetUser"
      ],
      "Resource": "arn:aws:cognito-idp:ap-southeast-1:<account-id>:userpool/*"
    }
  ]
}
```

### A2. Sign in the AWS CLI

1. **IAM** → **Users** → the deploy user → **Security credentials** → **Create access key** → **Command Line Interface (CLI)**. Copy the access key ID and the secret access key; the secret is shown once.
2. Create a profile:

   ```sh
   aws configure --profile <profile name>
   ```

   Enter the access key ID, the secret access key, region `ap-southeast-1` and output `json`. They are saved in `~/.aws/`, outside the repository.

3. Check that it signs in to the right account:

   ```sh
   aws sts get-caller-identity --profile <profile name>
   ```

   `Account` must be the target account ID and `Arn` the deploy user.

The access key does not expire. Replace it about every 90 days (create a new key, run `aws configure` again, delete the old key), and delete it at once if it leaks.

### A3. Create the Supabase project

1. Create a project named `emmaworks-staging`, region **Southeast Asia (Singapore)**, Free plan. Keep the database password in a password manager: Supabase does not show it again.
2. Open **Connect**, copy the **Transaction pooler** connection string (port `6543`) and put the password in place of `[YOUR-PASSWORD]`, without the brackets. A password with `@ : / ? # %` must be URL-encoded (`@` becomes `%40`); a password of letters and digits avoids this.
3. Add `?sslmode=require&uselibpqcompat=true` to the end, so the API connects over TLS.

The result has user `postgres.<project-ref>`, host `aws-0-ap-southeast-1.pooler.supabase.com`, port `6543`, database `postgres`, and ends with `?sslmode=require&uselibpqcompat=true`.

### A4. Store the connection string in Parameter Store

`read -rs` asks for the connection string from A3 without showing it, so the password stays out of the screen and the shell history:

```sh
read -rs 'DB_URL?Connection string: '
aws ssm put-parameter --profile <profile name> --region ap-southeast-1 \
  --name /emmaworks/staging/database-url \
  --type SecureString \
  --value "$DB_URL"
unset DB_URL
```

`read -rs 'NAME?prompt'` is zsh; in bash use `read -rsp 'Connection string: ' DB_URL`. The API reads the parameter when a Lambda instance starts.

### A5. Bootstrap CDK in both regions

From the repository root:

```sh
pnpm install --frozen-lockfile
cd infra
pnpm exec cdk bootstrap --profile <profile name> aws://<account-id>/ap-southeast-1 aws://<account-id>/us-east-1
```

Run it again only when a newer CDK version asks for a newer bootstrap stack, or for a new account or region.

## B. First deploy

Do these once per AWS account, after A. `cdk deploy` in B2 keeps running while it waits for the two certificates: do B3 and B4 in a second terminal.

```mermaid
flowchart TD
  B1[B1. Build] --> B2[B2. Start the deploy]
  B2 --> B3[B3. Validate the web certificate]
  B3 --> B4[B4. Validate the API certificate]
  B4 --> B5[B5. Get the outputs]
  B5 --> B6[B6. Point the subdomains]
  B6 --> B7[B7. Put the user pool in the web app]
  B7 --> B8[B8. Create the first users]
  B8 --> B9[B9. Smoke check]
```

### B1. Build

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm build
```

`pnpm build` writes the web app to `apps/web/dist/web/browser` (with the staging API URL from `apps/web/src/environments/environment.staging.ts`) and the API bundle to `apps/api/dist/lambda-bundle`. `cdk deploy` uploads both.

### B2. Start the deploy

```sh
cd infra
pnpm exec cdk diff --profile <profile name>
pnpm exec cdk deploy --all --profile <profile name>
```

1. Read the `cdk diff` output. Stop if it replaces or deletes a resource you did not expect.
2. `cdk deploy` lists **IAM Statement Changes** and asks `Do you wish to deploy these changes? (y/n)`. These are the permissions the stacks create: the API function reads the connection string and writes logs, API Gateway invokes the function, CloudFront reads the web bucket, and helper functions made by CDK copy the web build and pass the certificate between regions. Answer `y` if the list matches; answer `n` if it grants anything else.
3. `Emmaworks-Staging-Certificate` stops on `WebCertificate`: go to B3.

### B3. Validate the web certificate

1. Get the record:

   ```sh
   aws acm describe-certificate --profile <profile name> --region us-east-1 \
     --certificate-arn "$(aws acm list-certificates --profile <profile name> --region us-east-1 \
       --query "CertificateSummaryList[?DomainName=='hrms-staging.emmaworks.store'].CertificateArn" --output text)" \
     --query 'Certificate.DomainValidationOptions[0].ResourceRecord'
   ```

   It prints something like:

   ```json
   {
     "Name": "_3f2a9c….hrms-staging.emmaworks.store.",
     "Type": "CNAME",
     "Value": "_7b1e4d….acm-validations.aws."
   }
   ```

2. Sign in to GoDaddy → **My Products** → `emmaworks.store` → **DNS** → **Add New Record**: **Type** `CNAME`, **TTL** default, and

   | Name | Value |
   | --- | --- |
   | The printed `Name` without `.emmaworks.store.`, like `_3f2a9c….hrms-staging` | The printed `Value`, like `_7b1e4d….acm-validations.aws` |

   **Name** is the host part only: GoDaddy adds `.emmaworks.store` itself. **Save**.

3. Check the record, with the full printed `Name`. Both commands show the printed `Value`:

   ```sh
   dig +short CNAME _3f2a9c….hrms-staging.emmaworks.store
   nslookup -type=CNAME _3f2a9c….hrms-staging.emmaworks.store
   ```

4. Check the certificate. `PENDING_VALIDATION` turns into `ISSUED` a few minutes after the record is live, and the deploy goes on by itself:

   ```sh
   aws acm list-certificates --profile <profile name> --region us-east-1 \
     --query 'CertificateSummaryList[].[DomainName,Status]' --output table
   ```

### B4. Validate the API certificate

1. Wait until the deploy shows `Emmaworks-Staging` with `CREATE_IN_PROGRESS` for `AWS::CertificateManager::Certificate` and stops there.
2. Get the record:

   ```sh
   aws acm describe-certificate --profile <profile name> --region ap-southeast-1 \
     --certificate-arn "$(aws acm list-certificates --profile <profile name> --region ap-southeast-1 \
       --query "CertificateSummaryList[?DomainName=='api.hrms-staging.emmaworks.store'].CertificateArn" --output text)" \
     --query 'Certificate.DomainValidationOptions[0].ResourceRecord'
   ```

3. Add and check it as in B3 steps 2 to 4, with **Name** like `_8c1d….api.hrms-staging` and `list-certificates` in `--region ap-southeast-1`.

### B5. Get the outputs

When the deploy finishes it prints four outputs:

```
Emmaworks-Staging.ApiDnsTarget = d-abc123.execute-api.ap-southeast-1.amazonaws.com
Emmaworks-Staging.UserPoolClientId = 4h5j6k7l8m9n0p1q2r3s4t5u6v
Emmaworks-Staging.UserPoolId = ap-southeast-1_AbCdEf123
Emmaworks-Staging.WebDnsTarget = d1234abcd.cloudfront.net
```

To print them again:

```sh
aws cloudformation describe-stacks --profile <profile name> --region ap-southeast-1 \
  --stack-name Emmaworks-Staging --query 'Stacks[0].Outputs' --output table
```

### B6. Point the subdomains

1. Add two CNAMEs in GoDaddy, as in B3 step 2:

   | Name | Value |
   | --- | --- |
   | `hrms-staging` | `WebDnsTarget` from B5 |
   | `api.hrms-staging` | `ApiDnsTarget` from B5 |

2. Check them. The first name leads to the `….cloudfront.net` name, the second to the `….execute-api.ap-southeast-1.amazonaws.com` name, each followed by IP addresses:

   ```sh
   dig +short hrms-staging.emmaworks.store
   dig +short api.hrms-staging.emmaworks.store
   nslookup hrms-staging.emmaworks.store
   nslookup api.hrms-staging.emmaworks.store
   ```

Keep all four records: ACM renews the certificates on its own while the validation records exist. The two address values change only if a stack is destroyed and created again.

### B7. Put the user pool in the web app

The web app is built before the user pool exists, so this deploy's web app cannot log in yet.

1. Copy `UserPoolId` and `UserPoolClientId` from B5 into `cognito` of both `apps/web/src/environments/environment.staging.ts` and `apps/web/src/environments/environment.ts` (local development uses the staging pool).
2. Commit the change through a pull request ([GIT.md](conventions/GIT.md)).
3. Build and deploy again, as in [C2](#c2-deploy).

The IDs stay the same on later deploys; they change only if the user pool is created again.

### B8. Create the first users

Create one Admin and one HR user with [H. Create a user](#h-create-a-user).

### B9. Smoke check

Run [E. Smoke check](#e-smoke-check).

## C. Later deploys

### C1. Run database migrations

There are no migrations yet. Once there are, run them before C2, with the **direct** connection string (Supabase **Connect** → **Direct connection**, port `5432`). `read -rs` asks for it without showing it, so the password stays out of the screen and the shell history:

```sh
read -rs 'DB_DIRECT_URL?Direct connection string: '
export DB_DIRECT_URL
pnpm --filter @emmaworks/api exec prisma migrate deploy
unset DB_DIRECT_URL
```

`read -rs 'NAME?prompt'` is zsh; in bash use `read -rsp 'Direct connection string: ' DB_DIRECT_URL`.

### C2. Deploy

From the repository root, on the commit to deploy (normally `main` with CI passing):

```sh
pnpm install --frozen-lockfile
pnpm build
cd infra
pnpm exec cdk diff --profile <profile name>
pnpm exec cdk deploy --all --profile <profile name>
```

Read the `cdk diff` output first. No DNS work is needed. If the deploy prints a `UserPoolId` or `UserPoolClientId` that differs from `apps/web/src/environments/environment.staging.ts` (the first deploy that adds the user pool, or a pool created again), do [B7](#b7-put-the-user-pool-in-the-web-app) and [B8](#b8-create-the-first-users).

### C3. Smoke check

Run [E. Smoke check](#e-smoke-check).

## D. Change the database connection string

### D1. Get a new password

Supabase project → **Project Settings** → **Database** → **Reset database password**. Build the connection string as in [A3](#a3-create-the-supabase-project).

### D2. Overwrite the parameter

As in [A4](#a4-store-the-connection-string-in-parameter-store), with `--overwrite`:

```sh
read -rs 'DB_URL?New connection string: '
aws ssm put-parameter --profile <profile name> --region ap-southeast-1 \
  --name /emmaworks/staging/database-url \
  --type SecureString \
  --value "$DB_URL" \
  --overwrite
unset DB_URL
```

### D3. Restart the API function

A running Lambda instance keeps the value it read when it started, and `cdk deploy` without code changes does not touch the function. Changing its description starts new instances:

```sh
aws lambda update-function-configuration --profile <profile name> --region ap-southeast-1 \
  --function-name "$(aws lambda list-functions --profile <profile name> --region ap-southeast-1 \
    --query "Functions[?starts_with(FunctionName, 'Emmaworks-Staging-ApiFunction')].FunctionName" --output text)" \
  --description "db url updated $(date +%F)"
```

### D4. Smoke check

Run [E. Smoke check](#e-smoke-check).

## E. Smoke check

1. `curl https://api.hrms-staging.emmaworks.store/health` answers `200` with `"status":"UP"` and `"database":{"status":"UP",…}`.
2. `curl -i https://api.hrms-staging.emmaworks.store/me` answers `401`: the API needs a token.
3. `https://hrms-staging.emmaworks.store` opens the login page. Log in with a user from B8: the home page shows **Hello**, and under **Trạng thái hệ thống**: API **Hoạt động**, database **Hoạt động** and the database time.

## F. Read the API logs

The API writes one JSON line per event to a CloudWatch log group in `ap-southeast-1`, kept 30 days. Errors have `"level":"error"`.

```sh
aws logs describe-log-groups --profile <profile name> --region ap-southeast-1 \
  --log-group-name-prefix Emmaworks-Staging --query 'logGroups[].logGroupName' --output text

aws logs tail <log group name> --profile <profile name> --region ap-southeast-1 \
  --since 15m --filter-pattern '"error"'
```

Add `--follow` to watch new lines.

## G. Remove staging

```sh
cd infra
pnpm exec cdk destroy --all --profile <profile name>
```

This deletes the web bucket, the logs, the user pool with its users, and both certificates. Then delete the four records in GoDaddy. The Parameter Store parameter and the Supabase project stay until deleted by hand.

## H. Create a user

Until inviting users is built (phase 3), users are created here. Cognito emails the user a temporary password, valid 7 days; on the first login the web app asks for a new one.

```sh
POOL_ID="$(aws cloudformation describe-stacks --profile <profile name> --region ap-southeast-1 \
  --stack-name Emmaworks-Staging --query "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue" --output text)"

aws cognito-idp admin-create-user --profile <profile name> --region ap-southeast-1 \
  --user-pool-id "$POOL_ID" --username <email> \
  --user-attributes Name=email,Value=<email> Name=email_verified,Value=true \
  --desired-delivery-mediums EMAIL

aws cognito-idp admin-add-user-to-group --profile <profile name> --region ap-southeast-1 \
  --user-pool-id "$POOL_ID" --username <email> --group-name <Admin, HR or Employee>
```

The same can be done in the AWS console: **Cognito** → the user pool → **Users** → **Create user** (mark the email as verified), then **Groups** → the group → **Add user to group**. Do not create groups by hand: the stack creates `Admin`, `HR` and `Employee`.

Give each user exactly one group (BRD 3). Check it:

```sh
aws cognito-idp admin-list-groups-for-user --profile <profile name> --region ap-southeast-1 \
  --user-pool-id "$POOL_ID" --username <email> --query 'Groups[].GroupName' --output text
```

## Common errors

| Step | Error | Cause and fix |
| --- | --- | --- |
| Any | `aws`/`cdk` says no credentials, or `Unable to locate credentials` | The command has no `--profile`, so it looks for the `default` profile. Add `--profile <profile name>`. |
| Any | `AccessDeniedException … is not authorized to perform: <action>` | The deploy user's policy lacks that action. Compare it with [A1](#a1-create-the-deploy-user). |
| B2 | `cdk diff` fails: `Parameters: [ssm:/cdk/exports/Emmaworks-Staging/…] cannot be found` | First deploy only. The parameter carries the web certificate from `us-east-1` and is written when `Emmaworks-Staging-Certificate` is deployed. Go on with `cdk deploy`. |
| B2 | `Unknown option(s): --all` from `cdk diff` | `cdk diff` has no `--all`; it diffs every stack without it. |
| B2 | The deploy stays at `CREATE_IN_PROGRESS … AWS::CertificateManager::Certificate` | Not stuck: it waits for the validation record. Do B3 or B4. |
| B3, B4 | `dig` prints nothing, or `nslookup` says `NXDOMAIN` | The record is not saved, or its **Name** ends in `.emmaworks.store` so GoDaddy made `….emmaworks.store.emmaworks.store`. Fix the record in GoDaddy. |
| B3, B4 | The certificate stays `PENDING_VALIDATION` more than 15 minutes | The record does not match the `describe-certificate` output. Compare **Name** and **Value**. |
| B4 | `Invalid length for parameter CertificateArn, value: 0` | The API certificate does not exist yet. Wait for B4 step 1. |
| B6 | `dig` prints nothing, or `nslookup` says `NXDOMAIN` | The record is not saved or its **Name** is wrong. DNS changes can take up to the TTL to reach everyone. |
| B6 | `dig` prints the IP of the main site's server | A wildcard `*` record answers because the new record is not saved yet. |
| E | API **Không kết nối được** | `apiUrl` in `apps/web/src/environments/environment.staging.ts` must be `https://api.hrms-staging.emmaworks.store`. Rebuild and deploy again. |
| E | Database **Không kết nối được** | A Free Supabase project pauses after 7 days without activity: restore it in the Supabase dashboard. Otherwise [read the API logs](#f-read-the-api-logs). `password authentication failed` or `Tenant or user not found` means a wrong connection string: do [D](#d-change-the-database-connection-string). A TLS or certificate error means the string lacks `?sslmode=require&uselibpqcompat=true`. |
| E | API answers `5xx` | [Read the API logs](#f-read-the-api-logs). |
| E | Login says **Đã có lỗi xảy ra** for every user | The web app has the placeholder user pool. Do [B7](#b7-put-the-user-pool-in-the-web-app). |
| E | Login says **Tài khoản chưa được cấp vai trò** | The user is in no group, or in more than one. Fix it with `admin-add-user-to-group` ([H](#h-create-a-user)). |
| H | The temporary password expired (more than 7 days) | Send a new one: `admin-create-user` as in H with `--message-action RESEND`, without `--user-attributes`. |
| H | The temporary password email does not arrive | Cognito's own email sends at most 50 emails a day and may land in spam. Check spam, or wait a day. |
