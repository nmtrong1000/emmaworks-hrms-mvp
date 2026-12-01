import { CfnOutput, Stack, StackProps, Tags } from 'aws-cdk-lib';
import { ICertificate } from 'aws-cdk-lib/aws-certificatemanager';
import { Construct } from 'constructs';
import { ApiFunction } from './api-function';
import { ApiGateway } from './api-gateway';
import { EnvironmentSettings } from './config';
import { WebApp } from './web-app';

export interface EnvironmentStackProps extends StackProps {
  readonly settings: EnvironmentSettings;
  /** Certificate for settings.webDomainName, from the us-east-1 CertificateStack. */
  readonly webCertificate: ICertificate;
  /** Angular build output: apps/web/dist/web/browser. */
  readonly webBuildPath: string;
  /** Bundled API: apps/api/dist/lambda-bundle. */
  readonly apiBundlePath: string;
}

/** The stack of one environment (web app and API). Staging and production are built from this class. */
export class EnvironmentStack extends Stack {
  constructor(scope: Construct, id: string, props: EnvironmentStackProps) {
    super(scope, id, props);

    const { settings } = props;
    const webApp = new WebApp(this, 'WebApp', { settings, certificate: props.webCertificate });
    webApp.deploy(props.webBuildPath);
    const apiFunction = new ApiFunction(this, 'ApiFunction', {
      settings,
      bundlePath: props.apiBundlePath,
    });
    const apiGateway = new ApiGateway(this, 'ApiGateway', {
      handler: apiFunction.function,
      domainName: settings.apiDomainName,
      webOrigin: `https://${settings.webDomainName}`,
    });

    // CNAME targets to add in GoDaddy (docs/DEPLOY_RUNBOOK.md).
    new CfnOutput(this, 'WebDnsTarget', { value: webApp.distribution.distributionDomainName });
    new CfnOutput(this, 'ApiDnsTarget', { value: apiGateway.domainName.regionalDomainName });
  }
}

/** Tags every resource of a stack (docs/conventions/NAMING.md). */
export function tagStack(stack: Stack, settings: EnvironmentSettings): void {
  Tags.of(stack).add('project', 'emmaworks-hrms');
  Tags.of(stack).add('environment', settings.name);
  Tags.of(stack).add('managed-by', 'cdk');
}
