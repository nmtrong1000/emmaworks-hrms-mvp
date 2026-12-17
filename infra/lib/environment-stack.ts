import { CfnOutput, Stack, StackProps, Tags } from 'aws-cdk-lib';
import { ICertificate } from 'aws-cdk-lib/aws-certificatemanager';
import { Construct } from 'constructs';
import { Alarms } from './alarms';
import { ApiFunction } from './api-function';
import { ApiGateway } from './api-gateway';
import { Auth } from './auth';
import { EnvironmentSettings } from './config';
import { FileStorage } from './file-storage';
import { ScheduledJobs } from './scheduled-jobs';
import { WebApp } from './web-app';
import { WebMonitoring } from './web-monitoring';

export interface EnvironmentStackProps extends StackProps {
  readonly settings: EnvironmentSettings;
  readonly webCertificate: ICertificate;
  readonly webBuildPath: string;
  readonly apiBundlePath: string;
  readonly jobsBundlePath: string;
}

export function tagStack(stack: Stack, settings: EnvironmentSettings): void {
  Tags.of(stack).add('project', 'emmaworks-hrms');
  Tags.of(stack).add('environment', settings.name);
  Tags.of(stack).add('managed-by', 'cdk');
}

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
    const webMonitoring = new WebMonitoring(this, 'WebMonitoring', { settings });
    webMonitoring.deploySourceMaps(props.webBuildPath);
    const auth = new Auth(this, 'Auth', { settings });
    const apiFunction = new ApiFunction(this, 'ApiFunction', {
      settings,
      bundlePath: props.apiBundlePath,
      userPool: auth.userPool,
      userPoolClient: auth.webClient,
      emailDomain: settings.emailDomain,
      fileStorage,
    });
    const scheduledJobs = new ScheduledJobs(this, 'ScheduledJobs', {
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
      logRemovalPolicy: settings.dataRemovalPolicy,
    });
    new Alarms(this, 'Alarms', {
      settings,
      httpApi: apiGateway.httpApi,
      apiFunction,
      scheduledJobs,
    });

    new CfnOutput(this, 'WebDnsTarget', { value: webApp.distribution.distributionDomainName });
    new CfnOutput(this, 'ApiDnsTarget', { value: apiGateway.domainName.regionalDomainName });
    // Copied into the web app environment file.
    new CfnOutput(this, 'UserPoolId', { value: auth.userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: auth.webClient.userPoolClientId });
    new CfnOutput(this, 'WebMonitorId', { value: webMonitoring.appMonitor.attrId });
  }
}
