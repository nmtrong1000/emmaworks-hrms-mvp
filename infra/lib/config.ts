import { RemovalPolicy } from 'aws-cdk-lib';

export type EnvironmentName = 'staging' | 'production';

/** The only things that differ between environments. */
export interface EnvironmentSettings {
  readonly name: EnvironmentName;
  /** Stack name, per docs/conventions/NAMING.md. */
  readonly stackName: string;
  /** What happens to resources that hold data when the stack deletes them. */
  readonly dataRemovalPolicy: RemovalPolicy;
  readonly apiLogLevel: 'error' | 'warn' | 'info' | 'debug';
  /** Host name of the web app. DNS is managed outside AWS (GoDaddy). */
  readonly webDomainName: string;
  /** Host name of the API; must match apiUrl in apps/web/src/environments/environment.<name>.ts. */
  readonly apiDomainName: string;
}

export const STAGING: EnvironmentSettings = {
  name: 'staging',
  stackName: 'Emmaworks-Staging',
  dataRemovalPolicy: RemovalPolicy.DESTROY,
  apiLogLevel: 'info',
  webDomainName: 'hrms-staging.emmaworks.store',
  apiDomainName: 'api.hrms-staging.emmaworks.store',
};

/** Parameter Store name for a setting of an environment: /emmaworks/<environment>/<name>. */
export function getParameterName(environment: EnvironmentName, name: string): string {
  return `/emmaworks/${environment}/${name}`;
}
