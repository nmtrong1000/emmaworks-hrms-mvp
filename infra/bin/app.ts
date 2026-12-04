import { join } from 'node:path';
import { App } from 'aws-cdk-lib';
import { CertificateStack } from '@infra/lib/certificate-stack';
import { EmailStack } from '@infra/lib/email-stack';
import { EnvironmentStack, tagStack } from '@infra/lib/environment-stack';
import { STAGING } from '@infra/lib/config';

const REGION = 'ap-southeast-1';
/** CloudFront only uses certificates from us-east-1. */
const CLOUDFRONT_CERTIFICATE_REGION = 'us-east-1';
const repositoryRoot = join(__dirname, '..', '..');

const app = new App();

// The account comes from the deployer's AWS credentials; no account id is committed.
const account = process.env['CDK_DEFAULT_ACCOUNT'];
const settings = STAGING;

const certificateStack = new CertificateStack(app, `${settings.stackName}-Certificate`, {
  env: { account, region: CLOUDFRONT_CERTIFICATE_REGION },
  crossRegionReferences: true,
  domainName: settings.webDomainName,
});
tagStack(certificateStack, settings);

// Deployed before the environment stack: Cognito needs the identity verified (docs/DEPLOY_RUNBOOK.md).
const emailStack = new EmailStack(app, `${settings.stackName}-Email`, {
  env: { account, region: REGION },
  domainName: settings.emailDomain,
});
tagStack(emailStack, settings);

const stack = new EnvironmentStack(app, settings.stackName, {
  env: { account, region: REGION },
  crossRegionReferences: true,
  settings,
  webCertificate: certificateStack.certificate,
  webBuildPath: join(repositoryRoot, 'apps', 'web', 'dist', 'web', 'browser'),
  apiBundlePath: join(repositoryRoot, 'apps', 'api', 'dist', 'lambda-bundle'),
  jobsBundlePath: join(repositoryRoot, 'apps', 'api', 'dist', 'jobs-bundle'),
});
stack.addStackDependency(emailStack);
tagStack(stack, settings);
