import { Duration, TimeZone } from 'aws-cdk-lib';
import { IUserPool, IUserPoolClient } from 'aws-cdk-lib/aws-cognito';
import { Architecture, Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Schedule, ScheduleExpression } from 'aws-cdk-lib/aws-scheduler';
import { LambdaInvoke } from 'aws-cdk-lib/aws-scheduler-targets';
import { ScheduleTargetInput } from 'aws-cdk-lib/aws-scheduler';
import { EmailIdentity } from 'aws-cdk-lib/aws-ses';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { EnvironmentSettings, getParameterName } from './config';
import { FileStorage } from './file-storage';

export interface ScheduledJobsProps {
  readonly settings: EnvironmentSettings;
  readonly bundlePath: string;
  readonly userPool: IUserPool;
  readonly userPoolClient: IUserPoolClient;
  readonly fileStorage: FileStorage;
}

export class ScheduledJobs extends Construct {
  readonly function: Function;
  readonly logGroup: LogGroup;

  constructor(scope: Construct, id: string, props: ScheduledJobsProps) {
    super(scope, id);

    const databaseUrlParam = getParameterName(props.settings.name, 'database-url');
    this.logGroup = new LogGroup(this, 'Logs', {
      retention: RetentionDays.ONE_MONTH,
      removalPolicy: props.settings.dataRemovalPolicy,
    });

    this.function = new Function(this, 'Function', {
      description:
        'Daily jobs: data clean-up, approval and missing check-out reminders, run by EventBridge Scheduler',
      runtime: Runtime.NODEJS_24_X,
      architecture: Architecture.ARM_64,
      handler: 'index.handler',
      code: Code.fromAsset(props.bundlePath),
      memorySize: 512,
      timeout: Duration.minutes(5),
      logGroup: this.logGroup,
      environment: {
        APP_ENV: props.settings.name,
        APP_LOG_LEVEL: props.settings.apiLogLevel,
        DB_URL_PARAM: databaseUrlParam,
        DB_POOL_MAX: '1',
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
    props.userPool.grant(this.function, 'cognito-idp:AdminDeleteUser');
    props.fileStorage.grantCleanup(this.function);
    EmailIdentity.fromEmailIdentityName(
      this,
      'EmailIdentity',
      props.settings.emailDomain,
    ).grantSendEmail(this.function);

    new Schedule(this, 'CleanupSchedule', {
      description: 'Daily data clean-up',
      schedule: ScheduleExpression.cron({
        hour: '1',
        minute: '0',
        timeZone: TimeZone.ASIA_HO_CHI_MINH,
      }),
      target: new LambdaInvoke(this.function, {
        input: ScheduleTargetInput.fromObject({ job: 'cleanup' }),
        retryAttempts: 2,
      }),
    });

    new Schedule(this, 'ApprovalReminderSchedule', {
      description: 'Pending requests reminder; the job skips days off',
      schedule: ScheduleExpression.cron({
        hour: '8',
        minute: '0',
        timeZone: TimeZone.ASIA_HO_CHI_MINH,
      }),
      target: new LambdaInvoke(this.function, {
        input: ScheduleTargetInput.fromObject({ job: 'approval-reminder' }),
        retryAttempts: 2,
      }),
    });

    new Schedule(this, 'CheckoutReminderSchedule', {
      description: 'Daily missing-check-out reminder',
      schedule: ScheduleExpression.cron({
        hour: '20',
        minute: '0',
        timeZone: TimeZone.ASIA_HO_CHI_MINH,
      }),
      target: new LambdaInvoke(this.function, {
        input: ScheduleTargetInput.fromObject({ job: 'checkout-reminder' }),
        retryAttempts: 2,
      }),
    });

    new Schedule(this, 'LeaveYearlySchedule', {
      description: 'Yearly annual leave grant on 1 January',
      schedule: ScheduleExpression.cron({
        month: '1',
        day: '1',
        hour: '0',
        minute: '5',
        timeZone: TimeZone.ASIA_HO_CHI_MINH,
      }),
      target: new LambdaInvoke(this.function, {
        input: ScheduleTargetInput.fromObject({ job: 'leave-yearly' }),
        retryAttempts: 2,
      }),
    });
  }
}
