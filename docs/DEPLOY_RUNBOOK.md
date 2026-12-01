# Deploy runbook

How to deploy Emmaworks to staging from a developer machine. CI checks every change but does not deploy.

## What gets deployed

| Part | Where | Address |
| --- | --- | --- |
| Web app (Angular build) | S3 + CloudFront | `https://hrms-staging.emmaworks.store` |
| API (NestJS) | API Gateway + Lambda, `ap-southeast-1` | `https://api.hrms-staging.emmaworks.store` |
| Database | Supabase project `emmaworks-staging`, Singapore | Reached by the API only |

AWS resources are in two CDK stacks:

| Stack | Region | Holds |
| --- | --- | --- |
| `Emmaworks-Staging-Certificate` | `us-east-1` | HTTPS certificate of the web app (CloudFront only uses certificates from `us-east-1`) |
| `Emmaworks-Staging` | `ap-southeast-1` | Everything else, including the API's certificate |

The DNS of `emmaworks.store` is at GoDaddy. Staging adds four CNAME records there; the main site at `emmaworks.store` does not change.

## Needs

- Node.js 24 or later and pnpm (`corepack enable`).
- AWS CLI v2, signed in to the target account with rights to deploy CloudFormation stacks. Check with `aws sts get-caller-identity`. Add `--profile <name>` to every `aws` and `cdk` command, or set `AWS_PROFILE`, when the profile is not the default.
- Access to the Supabase organisation.
- Access to the DNS of `emmaworks.store` in GoDaddy.

## One-time setup

Do these once per AWS account, in order.

### 1. Create the Supabase project

1. Create a project named `emmaworks-staging`, region **Southeast Asia (Singapore)**, Free plan. Keep the database password in a password manager.
2. Open **Connect**, copy the **Transaction pooler** connection string (port `6543`) and fill in the password.
3. Add `?sslmode=require&uselibpqcompat=true` to the end, so the API connects over TLS. Without it the `pg` driver tries to verify Supabase's certificate against public CAs and refuses to connect.

The result has user `postgres.<project-ref>`, host `aws-0-ap-southeast-1.pooler.supabase.com`, port `6543`, database `postgres`, and ends with `?sslmode=require&uselibpqcompat=true`.

### 2. Store the connection string in Parameter Store

```sh
aws ssm put-parameter --region ap-southeast-1 \
  --name /emmaworks/staging/database-url \
  --type SecureString \
  --value '<connection string from step 1>'
```

The API reads it when a Lambda instance starts. To change it, run the same command with `--overwrite`, then redeploy so running instances pick it up.

### 3. Bootstrap CDK in both regions

From the repository root:

```sh
pnpm install --frozen-lockfile
cd infra
pnpm exec cdk bootstrap aws://<account-id>/ap-southeast-1 aws://<account-id>/us-east-1
```

## Deploy

From the repository root, on the commit to deploy (normally `main` with CI passing):

```sh
pnpm install --frozen-lockfile
pnpm build
cd infra
pnpm exec cdk diff --all
pnpm exec cdk deploy --all
```

- `pnpm build` writes the web app to `apps/web/dist/web/browser` (with the staging API URL from `apps/web/src/environments/environment.staging.ts`) and the API bundle to `apps/api/dist/lambda-bundle`. `cdk deploy` uploads both.
- Read the `cdk diff` output first. Stop if it replaces or deletes a resource you did not expect.
- The first deploy needs DNS records; see the next section. Later deploys need nothing else.

### Database migrations

There are no migrations yet. Once there are, run them before `cdk deploy`, with the **direct** connection string (Supabase **Connect** → **Direct connection**, port `5432`):

```sh
DB_DIRECT_URL='<direct connection string>' pnpm --filter @emmaworks/api exec prisma migrate deploy
```

## First deploy: DNS records in GoDaddy

### Adding a record

1. Sign in to GoDaddy → **My Products** → `emmaworks.store` → **DNS**.
2. **Add New Record**.
3. **Type** `CNAME`. **Name**: the host part only, without `.emmaworks.store` (GoDaddy adds it). **Value**: as given. **TTL**: default.
4. **Save**.

### The four records

The first `cdk deploy --all` stops twice, each time waiting for a certificate to be validated. Leave it running and add the record from a second terminal. Validation usually takes a few minutes after the record is saved.

**1. Web certificate**: when `Emmaworks-Staging-Certificate` is waiting on `WebCertificate`, get the record:

```sh
aws acm describe-certificate --region us-east-1 \
  --certificate-arn "$(aws acm list-certificates --region us-east-1 \
    --query "CertificateSummaryList[?DomainName=='hrms-staging.emmaworks.store'].CertificateArn" --output text)" \
  --query 'Certificate.DomainValidationOptions[0].ResourceRecord'
```

Add a CNAME with **Name** = the printed `Name` without `.emmaworks.store.` (like `_3f2a….hrms-staging`) and **Value** = the printed `Value`.

**2. API certificate**: when `Emmaworks-Staging` is waiting on the API certificate:

```sh
aws acm describe-certificate --region ap-southeast-1 \
  --certificate-arn "$(aws acm list-certificates --region ap-southeast-1 \
    --query "CertificateSummaryList[?DomainName=='api.hrms-staging.emmaworks.store'].CertificateArn" --output text)" \
  --query 'Certificate.DomainValidationOptions[0].ResourceRecord'
```

Add it the same way (**Name** like `_8c1d….api.hrms-staging`).

**3 and 4. Addresses**: when the deploy finishes it prints two outputs. Add:

| Name | Value |
| --- | --- |
| `hrms-staging` | `Emmaworks-Staging.WebDnsTarget`, like `d1234abcd.cloudfront.net` |
| `api.hrms-staging` | `Emmaworks-Staging.ApiDnsTarget`, like `d-abc123.execute-api.ap-southeast-1.amazonaws.com` |

Check with `dig +short hrms-staging.emmaworks.store` and `dig +short api.hrms-staging.emmaworks.store`.

Keep all four records: ACM renews the certificates on its own while the validation records exist. The two address values change only if a stack is destroyed and created again.

## Smoke check

After every deploy:

1. `curl https://api.hrms-staging.emmaworks.store/health` answers `200` with `"status":"UP"` and `"database":{"status":"UP",…}`.
2. `https://hrms-staging.emmaworks.store` shows **Hello**, and under **Trạng thái hệ thống**: API **Hoạt động**, database **Hoạt động** and the database time.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Deploy waits on a certificate for a long time | The validation record in GoDaddy is missing or wrong. Compare it with the `describe-certificate` output; the GoDaddy **Name** must not end in `.emmaworks.store`. |
| Site or API does not open | The two address records must point to `WebDnsTarget` and `ApiDnsTarget`. DNS changes can take up to the TTL to reach everyone. |
| Page opens but the API shows **Không kết nối được** | `apiUrl` in `apps/web/src/environments/environment.staging.ts` must be `https://api.hrms-staging.emmaworks.store`; rebuild and redeploy after changing it. |
| Database **Không kết nối được** | A Free Supabase project pauses after 7 days without activity: restore it in the Supabase dashboard. Otherwise check the Parameter Store value and the API logs. |
| API answers `5xx` | The `ApiFunction` log group in CloudWatch (`ap-southeast-1`, kept 30 days). One JSON line per event; errors have `"level":"error"`. |

## Remove staging

```sh
cd infra
pnpm exec cdk destroy --all
```

This deletes the web bucket, the logs and both certificates. Then delete the four records in GoDaddy. The Parameter Store parameter and the Supabase project stay until deleted by hand.
