import { Duration } from 'aws-cdk-lib';
import { Architecture, Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { EnvironmentSettings, parameterName } from './config';

export interface ApiFunctionProps {
  readonly settings: EnvironmentSettings;
  /** Folder holding the bundled API: apps/api/dist/lambda-bundle. */
  readonly bundlePath: string;
}

/** HLD C2 "API Function": the NestJS API on Lambda, outside any VPC (ADR 0004). */
export class ApiFunction extends Construct {
  readonly function: Function;
  readonly logGroup: LogGroup;

  constructor(scope: Construct, id: string, props: ApiFunctionProps) {
    super(scope, id);

    // The connection string is a SecureString created by hand before the first deploy;
    // the stack only knows its name (NFR-14).
    const databaseUrlParam = parameterName(props.settings.name, 'database-url');

    this.logGroup = new LogGroup(this, 'Logs', {
      retention: RetentionDays.ONE_MONTH,
      removalPolicy: props.settings.dataRemovalPolicy,
    });

    this.function = new Function(this, 'Function', {
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      handler: 'index.handler',
      code: Code.fromAsset(props.bundlePath),
      memorySize: 1024,
      timeout: Duration.seconds(10),
      logGroup: this.logGroup,
      environment: {
        APP_ENV: props.settings.name,
        APP_LOG_LEVEL: props.settings.apiLogLevel,
        DB_URL_PARAM: databaseUrlParam,
        DB_POOL_MAX: '1',
        NODE_OPTIONS: '--enable-source-maps',
      },
    });

    StringParameter.fromSecureStringParameterAttributes(this, 'DatabaseUrl', {
      parameterName: databaseUrlParam,
    }).grantRead(this.function);
  }
}
