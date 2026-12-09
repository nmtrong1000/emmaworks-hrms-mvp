import { CfnOutput, Stack, StackProps, Tags } from 'aws-cdk-lib';
import { ICertificate } from 'aws-cdk-lib/aws-certificatemanager';
import { Construct } from 'constructs';
import { ApiFunction } from './api-function';
import { ApiGateway } from './api-gateway';
import { Auth } from './auth';
import { EnvironmentSettings } from './config';
import { FileStorage } from './file-storage';
import { ScheduledJobs } from './scheduled-jobs';
import { WebApp } from './web-app';

export interface EnvironmentStackProps extends StackProps {
  readonly settings: EnvironmentSettings;
  /** Certificate for settings.webDomainName, from the us-east-1 CertificateStack. */
  readonly webCertificate: ICertificate;
  /** Angular build output: apps/web/dist/web/browser. */
  readonly webBuildPath: string;
  /** Bundled API: apps/api/dist/lambda-bundle. */
  readonly apiBundlePath: string;
  /** Bundled Scheduled Jobs: apps/api/dist/jobs-bundle. */
  readonly jobsBundlePath: string;
}

/** The stack of one environment (web app and API). Staging and production are built from this class. */
export class EnvironmentStack extends Stack {
  constructor(scope: Construct, id: string, props: EnvironmentStackProps) {
    super(scope, id, props);

    const { settings } = props;
    const fileStorage = new FileStorage(this, 'FileStorage', { settings });
    const webApp = new WebApp(this, 'WebApp', {
      settings,
      certificate: props.webCertificate,
      fileStorageDomainName: fileStorage.bucket.bucketRegionalDomainName,
    });
    webApp.deploy(props.webBuildPath);
    const auth = new Auth(this, 'Auth', { settings });
    const apiFunction = new ApiFunction(this, 'ApiFunction', {
      settings,
      bundlePath: props.apiBundlePath,
      userPool: auth.userPool,
      userPoolClient: auth.webClient,
      emailDomain: settings.emailDomain,
      fileStorage,
    });
    new ScheduledJobs(this, 'ScheduledJobs', {
      settings,
      bundlePath: props.jobsBundlePath,
      userPool: auth.userPool,
      userPoolClient: auth.webClient,
      fileStorage,
    });
    const apiGateway = new ApiGateway(this, 'ApiGateway', {
      handler: apiFunction.function,
      domainName: settings.apiDomainName,
      webOrigin: `https://${settings.webDomainName}`,
      userPool: auth.userPool,
      userPoolClient: auth.webClient,
    });

    // CNAME targets to add in GoDaddy (docs/DEPLOY_RUNBOOK.md).
    new CfnOutput(this, 'WebDnsTarget', { value: webApp.distribution.distributionDomainName });
    new CfnOutput(this, 'ApiDnsTarget', { value: apiGateway.domainName.regionalDomainName });
    // Copied into apps/web/src/environments/environment.<name>.ts (docs/DEPLOY_RUNBOOK.md).
    new CfnOutput(this, 'UserPoolId', { value: auth.userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: auth.webClient.userPoolClientId });
  }
}

/** Tags every resource of a stack (docs/conventions/NAMING.md). */
export function tagStack(stack: Stack, settings: EnvironmentSettings): void {
  Tags.of(stack).add('project', 'emmaworks-hrms');
  Tags.of(stack).add('environment', settings.name);
  Tags.of(stack).add('managed-by', 'cdk');
}
