import { RemovalPolicy } from 'aws-cdk-lib';

export type EnvironmentName = 'staging' | 'production';

export interface EnvironmentSettings {
  readonly name: EnvironmentName;
  readonly stackName: string;
  readonly dataRemovalPolicy: RemovalPolicy;
  readonly apiLogLevel: 'error' | 'warn' | 'info' | 'debug';
  readonly webDomainName: string;
  /** Host name of the API; must match apiUrl in the web app environment file. */
  readonly apiDomainName: string;
  readonly emailDomain: string;
  readonly emailFromAddress: string;
}

export const STAGING: EnvironmentSettings = {
  name: 'staging',
  stackName: 'Emmaworks-Staging',
  dataRemovalPolicy: RemovalPolicy.DESTROY,
  apiLogLevel: 'info',
  webDomainName: 'hrms-staging.emmaworks.store',
  apiDomainName: 'api.hrms-staging.emmaworks.store',
  emailDomain: 'emmaworks.store',
  emailFromAddress: 'no-reply@emmaworks.store',
};

export function getParameterName(environment: EnvironmentName, name: string): string {
  return `/emmaworks/${environment}/${name}`;
}
