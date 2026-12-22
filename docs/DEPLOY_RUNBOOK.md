# Deploy runbook

How to deploy Emmaworks to staging from a developer machine. CI checks every change but does not deploy.

## What gets deployed

| Part | Where | Address |
| --- | --- | --- |
| Web app (Angular build) | S3 + CloudFront | `https://hrms-staging.emmaworks.store` |
| API (NestJS) | API Gateway + Lambda, `ap-southeast-1` | `https://api.hrms-staging.emmaworks.store` |
| Login | Cognito user pool, `ap-southeast-1` | Used by the web app |
| Email | SES identity of `emmaworks.store`, `ap-southeast-1` | Sends from `no-reply@emmaworks.store` |
| Scheduled Jobs | Lambda run by EventBridge Scheduler, times in Asia/Ho_Chi_Minh | Data clean-up (01:00), approval reminder (08:00), missing check-out reminder (20:00), annual leave grant (1 January) |
| Database | Supabase project `emmaworks-staging`, Singapore | Reached by the API only |

AWS resources are in two CDK stacks:

| Stack | Region | Holds |
| --- | --- | --- |
| `Emmaworks-Staging-Certificate` | `us-east-1` | HTTPS certificate of the web app (CloudFront only uses certificates from `us-east-1`) |
| `Emmaworks-Staging-Email` | `ap-southeast-1` | SES identity of `emmaworks.store`; deployed first, because Cognito takes only a verified identity |
| `Emmaworks-Staging` | `ap-southeast-1` | Everything else, including the API's certificate |

The DNS of `emmaworks.store` is at GoDaddy. Staging adds seven CNAME records there: four for its subdomains and certificates, three for SES DKIM. The main site at `emmaworks.store` does not change.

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
      "Sid": "CheckEmailIdentity",
      "Effect": "Allow",
      "Action": ["ses:GetEmailIdentity", "ses:GetAccount"],
      "Resource": "*"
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

### A4a. Create the column encryption key

The API encrypts national ID and bank account numbers with this key. An environment deployed before phase 4 needs this step once, before its next deploy. The key is generated straight into the parameter, so it never shows on the screen:

```sh
aws ssm put-parameter --profile <profile name> --region ap-southeast-1 \
  --name /emmaworks/staging/column-encryption-key \
  --type SecureString \
  --value "$(node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))")"
```

Never overwrite or delete this parameter: values encrypted with the old key cannot be read again. Keep a copy in the password manager:

```sh
aws ssm get-parameter --profile <profile name> --region ap-southeast-1 \
  --name /emmaworks/staging/column-encryption-key --with-decryption \
  --query Parameter.Value --output text
```

### A4b. Set the address that receives alarms

The deploy fails without this parameter. An environment deployed before the alarms needs this step once, before its next deploy:

```sh
aws ssm put-parameter --profile <profile name> --region ap-southeast-1 \
  --name /emmaworks/staging/alarm-email \
  --type String \
  --value "<email address>"
```

After the deploy, AWS sends **AWS Notification - Subscription Confirmation** to the address. Click **Confirm subscription** in it: no alarm is emailed before that. If the email is lost or its link has expired: AWS console → **SNS** → **Subscriptions** → select the address → **Request confirmation**.

### A5. Bootstrap CDK in both regions

From the repository root:

```sh
pnpm install --frozen-lockfile
cd infra
pnpm exec cdk bootstrap --profile <profile name> aws://<account-id>/ap-southeast-1 aws://<account-id>/us-east-1
```

Run it again only when a newer CDK version asks for a newer bootstrap stack, or for a new account or region.

### A6. Verify the email domain in SES

Cognito sends through SES only from a verified identity, so the SES stack goes first, alone. Do this before the first deploy of phase 3 or later.

1. Build as in [B1](#b1-build), then deploy the SES stack:

   ```sh
   cd infra
   pnpm exec cdk deploy Emmaworks-Staging-Email --profile <profile name>
   ```

   It prints three outputs `DkimRecord1` to `DkimRecord3`, each `<name> CNAME <value>`, such as `abc123._domainkey.emmaworks.store CNAME abc123.dkim.amazonses.com`.

2. Add the three CNAMEs in GoDaddy as in [B3](#b3-validate-the-web-certificate) step 2. **Name** is the part before `.emmaworks.store`, such as `abc123._domainkey`; **Value** is the `….dkim.amazonses.com` name.

3. Wait until SES reports the domain verified, usually within an hour. This prints `True`:

   ```sh
   aws sesv2 get-email-identity --profile <profile name> --region ap-southeast-1 \
     --email-identity emmaworks.store --query 'VerifiedForSendingStatus'
   ```

Keep the three records: SES checks them for as long as it signs email for the domain.

### A7. Ask for SES production access

A new SES account is in the sandbox: it emails only addresses verified one by one. Staging and production both leave it (phase 3 decision).

1. AWS console, region **Asia Pacific (Singapore)** → **Amazon SES** → **Get set up** → **Request production access**.
2. Fill in: **Mail type** `Transactional`; **Website URL** the web app address; **Use case**: an internal HR app of one company, emails only to its own employees: invitations, password reset codes, leave notices and reminders, fewer than 2,000 a month; bounces and complaints are watched in the SES dashboard and an address that bounces is corrected in the employee's profile.
3. AWS answers by email, usually within a day. Check it; this prints `True`:

   ```sh
   aws sesv2 get-account --profile <profile name> --region ap-southeast-1 \
     --query 'ProductionAccessEnabled'
   ```

Until then SES sends only to addresses verified in **Amazon SES** → **Identities** → **Create identity** → **Email address**.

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

`pnpm build` writes the web app to `apps/web/dist/web/browser` (with the staging API URL from `apps/web/src/environments/environment.staging.ts`), the API bundle to `apps/api/dist/lambda-bundle` and the Scheduled Jobs bundle to `apps/api/dist/jobs-bundle`. `cdk deploy` uploads all three.

### B2. Start the deploy

```sh
cd infra
pnpm exec cdk diff --profile <profile name>
pnpm exec cdk deploy --all --profile <profile name>
```

1. Read the `cdk diff` output. Stop if it replaces or deletes a resource you did not expect.
2. `cdk deploy` lists **IAM Statement Changes** and asks `Do you wish to deploy these changes? (y/n)`. These are the permissions the stacks create: the API function reads the connection string, writes logs, manages users of its own user pool and sends email from the SES identity; the Scheduled Jobs function reads the connection string and deletes users of the pool; the Scheduler invokes the Scheduled Jobs function; API Gateway invokes the API function; CloudFront reads the web bucket; and helper functions made by CDK copy the web build and pass the certificate between regions. Answer `y` if the list matches; answer `n` if it grants anything else.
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

When the deploy finishes it prints five outputs:

```
Emmaworks-Staging.ApiDnsTarget = d-abc123.execute-api.ap-southeast-1.amazonaws.com
Emmaworks-Staging.UserPoolClientId = 4h5j6k7l8m9n0p1q2r3s4t5u6v
Emmaworks-Staging.UserPoolId = ap-southeast-1_AbCdEf123
Emmaworks-Staging.WebDnsTarget = d1234abcd.cloudfront.net
Emmaworks-Staging.WebMonitorId = 1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d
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

### B7. Put the user pool and the web monitor in the web app

The web app is built before the user pool and the web monitor exist, so this deploy's web app cannot log in or report its errors yet.

1. Copy `UserPoolId` and `UserPoolClientId` from B5 into `cognito` of both `apps/web/src/environments/environment.staging.ts` and `apps/web/src/environments/environment.ts` (local development uses the staging pool). Copy `WebMonitorId` into `rumAppMonitorId` of `environment.staging.ts` only.
2. Commit the change through a pull request ([GIT.md](conventions/GIT.md)).
3. Build and deploy again, as in [C2](#c2-deploy).

The IDs stay the same on later deploys; they change only if the user pool or the web monitor is created again.

### B8. Create the first users

Create one Admin, one Manager and one HR user with [H](#h-create-the-first-users). HR then creates the other profiles, and Admin invites everyone else in the app, under **Tài khoản**.

### B9. Smoke check

Run [E. Smoke check](#e-smoke-check).

## C. Later deploys

### C1. Run database migrations

Run them before C2, with the connection string from Supabase **Connect** → **Connection String** → **Method: Session pooler**. `read -rs` asks for it without showing it, so the password stays out of the screen and the shell history:

```sh
read -rs 'DB_DIRECT_URL?Session pooler connection string: '
export DB_DIRECT_URL
pnpm --filter @emmaworks/api exec prisma migrate deploy
unset DB_DIRECT_URL
```

`read -rs 'NAME?prompt'` is zsh; in bash use `read -rsp 'Session pooler connection string: ' DB_DIRECT_URL`.

### C2. Deploy

From the repository root, on the commit to deploy (normally `main`; CI runs on the pull request, not again after the merge):

```sh
pnpm install --frozen-lockfile
pnpm build
cd infra
pnpm exec cdk diff --profile <profile name>
pnpm exec cdk deploy --all --profile <profile name>
```

Read the `cdk diff` output first. No DNS work is needed once [A6](#a6-verify-the-email-domain-in-ses) is done. If the deploy prints a `UserPoolId` or `UserPoolClientId` that differs from `apps/web/src/environments/environment.staging.ts` (the first deploy that adds the user pool, or a pool created again), do [B7](#b7-put-the-user-pool-and-the-web-monitor-in-the-web-app) and [B8](#b8-create-the-first-users). If only `WebMonitorId` differs, do B7.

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

API Gateway writes one line per request, refused ones included, to the log group whose name has `ApiGatewayAccessLogs`. To find a request by the `meta.requestId` of its answer, run this on that log group in CloudWatch → **Logs Insights**:

```
filter requestId = "<request id>"
| fields @timestamp, method, path, status, latencyMs, lambdaRequestId
```

`lambdaRequestId` is the `@requestId` of the same request in the API function's log group.

### F2. Alarms

Two CloudWatch alarms email the address of [A4b](#a4b-set-the-address-that-receives-alarms), once each time they go off:

| Alarm | Goes off when | Then |
| --- | --- | --- |
| `ApiErrors` | The API answers 3 requests with a `5xx` in 5 minutes | Read the errors in the API logs as above |
| `SilentFailures` | A scheduled job crashes, or an error other than a failed request is logged, such as an email not sent | Read the errors in the logs of the API and of the Scheduled Jobs |

The email says which alarm went off and when, in UTC (Vietnam time is 7 hours ahead), but not what failed. To find the error, open CloudWatch → **Logs Insights**, select the log groups whose names have `ApiFunctionLogs` and `ScheduledJobsLogs`, set the time range around the time in the email and run:

```
filter level = "error" or @message like /ERROR/
| fields @timestamp, @log, event, errorMessage, @message
| sort @timestamp desc
```

An alarm goes back to `OK` by itself, without an email. Its state and past changes are in CloudWatch → **Alarms** → the alarm → **History**.

To test the emails: AWS console → **Lambda** → the function whose name has `ScheduledJobsFunction` → **Test**, with the event `{"job":"alarm-test"}`. The run fails with `Unknown job alarm-test` and changes no data; the `SilentFailures` email arrives within about 10 minutes.

### F3. Errors of the web app

AWS console → **CloudWatch** → **RUM** → `Emmaworks-Staging` → **Errors**. An error shows its page, browser and stack trace, mapped back to the TypeScript source. Failed API requests are not here: find them in the access log.

To test it, open the staging app, run this in the DevTools console and look in RUM a few minutes later:

```js
setTimeout(() => { throw new Error('RUM test'); });
```

## G. Remove staging

```sh
cd infra
pnpm exec cdk destroy --all --profile <profile name>
```

This deletes the web bucket, the logs, the user pool with its users, the Scheduled Jobs, the SES identity and both certificates. Then delete the seven records in GoDaddy. The Parameter Store parameter and the Supabase project stay until deleted by hand.

## H. Create the first users

An empty system needs three users created by hand, each with another email:

| User | Employee profile | Why by hand |
| --- | --- | --- |
| Admin | No | Only an Admin invites users |
| Manager | Yes | Only a Manager approves the requests of HR users and Managers |
| HR | Yes | Admin invites only people who have a profile, and only HR and Managers create profiles |

A system that already has an Admin needs none of this: the Admin gives the Manager role in the app, under **Tài khoản**.

### H1. Create the logins

For each of the three, in the AWS console → **Cognito** → the user pool:

1. **Users** → **Create user**; mark the email as verified.
2. **Groups** → `Admin`, `Manager` or `HR` → **Add user to group**. A user is in one group only.
3. Copy the user's `sub` from its page.

### H2. Create the Admin account

Supabase → the project → **SQL Editor**, with the email in lower case:

```sql
insert into hrms.user_accounts (id, cognito_sub, email, role, status, language, created_at, updated_at)
values (gen_random_uuid(), '<sub>', '<email>', 'ADMIN', 'ACTIVE', 'VI', now(), now());
```

### H3. Create the Manager and the HR user

In the same **SQL Editor**, one statement creates a department, a position for each, both profiles and both accounts. The two positions must differ. Emails are in lower case, dates are `YYYY-MM-DD`; the contract type is `PROBATION`, `DEFINITE_TERM` or `INDEFINITE_TERM`:

```sql
with people (role, sub, email, code, full_name, position, start_date, contract_type) as (
  values
    ('MANAGER', '<sub>', '<email>', '<employee code>', '<full name>', '<position>', '<start date>', '<contract type>'),
    ('HR', '<sub>', '<email>', '<employee code>', '<full name>', '<position>', '<start date>', '<contract type>')
), department as (
  insert into hrms.departments (id, name, created_at, updated_at)
  values (gen_random_uuid(), '<department>', now(), now()) returning id
), positions as (
  insert into hrms.positions (id, name, created_at, updated_at)
  select gen_random_uuid(), position, now(), now() from people returning id, name
), employees as (
  insert into hrms.employees (id, code, full_name, work_email, department_id, position_id,
                              start_date, contract_type, status, created_at, updated_at)
  select gen_random_uuid(), people.code, people.full_name, people.email, department.id, positions.id,
         people.start_date::date, people.contract_type::hrms.contract_type, 'ACTIVE', now(), now()
  from people join positions on positions.name = people.position cross join department
  returning id, work_email
)
insert into hrms.user_accounts (id, cognito_sub, email, role, status, language, employee_id,
                                created_at, updated_at)
select gen_random_uuid(), people.sub, people.email, people.role::hrms.role, 'ACTIVE', 'VI', employees.id,
       now(), now()
from people join employees on employees.work_email = people.email;
```

### H4. Complete the two profiles in the app

1. The Manager opens the HR user under **Nhân viên** and fills in the rest of the profile, the shift and the documents.
2. The Manager does the same for their own data under **Hồ sơ của tôi** → **Yêu cầu thay đổi**, then approves the request under **Duyệt yêu cầu**.

## Common errors

| Step | Error | Cause and fix |
| --- | --- | --- |
| Any | `aws`/`cdk` says no credentials, or `Unable to locate credentials` | The command has no `--profile`, so it looks for the `default` profile. Add `--profile <profile name>`. |
| Any | `AccessDeniedException … is not authorized to perform: <action>` | The deploy user's policy lacks that action. Compare it with [A1](#a1-create-the-deploy-user). |
| B2 | `cdk diff` fails: `Parameters: [ssm:/cdk/exports/Emmaworks-Staging/…] cannot be found` | First deploy only. The parameter carries the web certificate from `us-east-1` and is written when `Emmaworks-Staging-Certificate` is deployed. Go on with `cdk deploy`. |
| B2, C2 | `UserPool` fails with an error that the SES identity is not verified | [A6](#a6-verify-the-email-domain-in-ses) is not done, or SES has not verified the domain yet. Finish A6, then deploy again. |
| Any | An invitation fails with `ADMINISTRATION_INVITATION_NOT_SENT`, or a reset code never arrives | SES is still in the sandbox and the address is not verified: [A7](#a7-ask-for-ses-production-access). The account exists; Admin resends the invitation once SES sends. |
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
| E | Login says **Đã có lỗi xảy ra** for every user | The web app has the placeholder user pool. Do [B7](#b7-put-the-user-pool-and-the-web-monitor-in-the-web-app). |
| E | Login says **Tài khoản chưa được cấp vai trò** | The user is in no group, or in more than one. Fix the user's groups as in [H1](#h1-create-the-logins). |
| H | The temporary password expired (more than 7 days) | Send a new one: `admin-create-user` as in H with `--message-action RESEND`, without `--user-attributes`. |
| H | The temporary password email does not arrive | Cognito's own email sends at most 50 emails a day and may land in spam. Check spam, or wait a day. |
