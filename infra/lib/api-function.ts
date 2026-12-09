import { Duration } from 'aws-cdk-lib';
import { IUserPool, IUserPoolClient } from 'aws-cdk-lib/aws-cognito';
import { Architecture, Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { EmailIdentity } from 'aws-cdk-lib/aws-ses';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { EnvironmentSettings, getParameterName } from './config';
import { FileStorage } from './file-storage';

export interface ApiFunctionProps {
  readonly settings: EnvironmentSettings;
  /** Folder holding the bundled API: apps/api/dist/lambda-bundle. */
  readonly bundlePath: string;
  /** User pool and web app client whose access tokens the API verifies (ADR 0012). */
  readonly userPool: IUserPool;
  readonly userPoolClient: IUserPoolClient;
  /** Domain of the SES identity the Mail Service sends from (EmailStack). */
  readonly emailDomain: string;
  /** Bucket of employee documents (File Service). */
  readonly fileStorage: FileStorage;
}

/** Cognito admin calls the Administration module makes (apps/api/src/modules/administration/user-directory.ts). */
export const USER_ADMIN_ACTIONS = [
  'cognito-idp:AdminCreateUser',
  'cognito-idp:AdminAddUserToGroup',
  'cognito-idp:AdminRemoveUserFromGroup',
  'cognito-idp:AdminDisableUser',
  'cognito-idp:AdminEnableUser',
  'cognito-idp:AdminUserGlobalSignOut',
  'cognito-idp:AdminUpdateUserAttributes',
  'cognito-idp:AdminSetUserPassword',
  'cognito-idp:AdminGetUser',
  'cognito-idp:AdminDeleteUser',
];

/** HLD C2 "API Function": the NestJS API on Lambda, outside any VPC (ADR 0004). */
export class ApiFunction extends Construct {
  readonly function: Function;
  readonly logGroup: LogGroup;

  constructor(scope: Construct, id: string, props: ApiFunctionProps) {
    super(scope, id);

    // The connection string is a SecureString created by hand before the first deploy;
    // the stack only knows its name (NFR-14).
    const databaseUrlParam = getParameterName(props.settings.name, 'database-url');
    // Master key of the column encryption (ADR 0017), created by hand like the database URL.
    const columnKeyParam = getParameterName(props.settings.name, 'column-encryption-key');

    this.logGroup = new LogGroup(this, 'Logs', {
      retention: RetentionDays.ONE_MONTH,
      removalPolicy: props.settings.dataRemovalPolicy,
    });

    this.function = new Function(this, 'Function', {
      description: 'HTTP API (NestJS): every route behind API Gateway',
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
        COLUMN_KEY_PARAM: columnKeyParam,
        DOCUMENTS_BUCKET: props.fileStorage.bucket.bucketName,
        COGNITO_USER_POOL_ID: props.userPool.userPoolId,
        COGNITO_CLIENT_ID: props.userPoolClient.userPoolClientId,
        SES_FROM_ADDRESS: props.settings.emailFromAddress,
        APP_WEB_URL: `https://${props.settings.webDomainName}`,
        NODE_OPTIONS: '--enable-source-maps',
      },
    });

    StringParameter.fromSecureStringParameterAttributes(this, 'DatabaseUrl', {
      parameterName: databaseUrlParam,
    }).grantRead(this.function);
    StringParameter.fromSecureStringParameterAttributes(this, 'ColumnEncryptionKey', {
      parameterName: columnKeyParam,
    }).grantRead(this.function);
    props.fileStorage.grantDocumentAccess(this.function);
    props.userPool.grant(this.function, ...USER_ADMIN_ACTIONS);
    EmailIdentity.fromEmailIdentityName(this, 'EmailIdentity', props.emailDomain).grantSendEmail(
      this.function,
    );
  }
}
