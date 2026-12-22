import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App, RemovalPolicy } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { CertificateStack } from '@infra/lib/certificate-stack';
import { EmailStack } from '@infra/lib/email-stack';
import { EnvironmentStack, tagStack } from '@infra/lib/environment-stack';
import { EnvironmentSettings, STAGING } from '@infra/lib/config';

const PRODUCTION_LIKE: EnvironmentSettings = {
  ...STAGING,
  name: 'production',
  stackName: 'Emmaworks-Production',
  dataRemovalPolicy: RemovalPolicy.RETAIN,
  webDomainName: 'hrms.example.com',
  apiDomainName: 'api.hrms.example.com',
};

function renderString(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  const join = (value as { 'Fn::Join'?: [string, unknown[]] })['Fn::Join'];
  if (join !== undefined) {
    return join[1].map(renderString).join(join[0]);
  }
  return '<ref>';
}

function findDocumentsBucket(template: Template): Record<string, unknown> {
  const buckets = Object.values(
    template.findResources('AWS::S3::Bucket', {
      Properties: { LifecycleConfiguration: Match.anyValue() },
    }),
  ) as { Properties: Record<string, unknown> }[];
  expect(buckets).toHaveLength(1);
  return buckets[0].Properties;
}

interface Synthesized {
  readonly main: Template;
  readonly certificate: Template;
  readonly email: Template;
}

function synthesize(settings: EnvironmentSettings): Synthesized {
  const root = mkdtempSync(join(tmpdir(), 'emmaworks-infra-'));
  const webBuildPath = join(root, 'web');
  const apiBundlePath = join(root, 'api');
  const jobsBundlePath = join(root, 'jobs');
  mkdirSync(webBuildPath);
  mkdirSync(apiBundlePath);
  mkdirSync(jobsBundlePath);
  writeFileSync(join(jobsBundlePath, 'index.js'), 'exports.handler = async () => undefined;');
  writeFileSync(join(webBuildPath, 'index.html'), '<html></html>');
  writeFileSync(join(apiBundlePath, 'index.js'), 'exports.handler = async () => ({});');

  const app = new App();
  const certificateStack = new CertificateStack(app, `${settings.stackName}-Certificate`, {
    env: { account: '123456789012', region: 'us-east-1' },
    crossRegionReferences: true,
    domainName: settings.webDomainName,
  });
  const stack = new EnvironmentStack(app, settings.stackName, {
    env: { account: '123456789012', region: 'ap-southeast-1' },
    crossRegionReferences: true,
    settings,
    webCertificate: certificateStack.certificate,
    webBuildPath,
    apiBundlePath,
    jobsBundlePath,
  });
  tagStack(stack, settings);
  const emailStack = new EmailStack(app, `${settings.stackName}-Email`, {
    env: { account: '123456789012', region: 'ap-southeast-1' },
    domainName: settings.emailDomain,
  });
  return {
    main: Template.fromStack(stack),
    certificate: Template.fromStack(certificateStack),
    email: Template.fromStack(emailStack),
  };
}

const API_DESCRIPTION = 'HTTP API (NestJS): every route behind API Gateway';
const JOBS_DESCRIPTION =
  'Daily jobs: data clean-up, approval and missing check-out reminders, run by EventBridge Scheduler';

describe('EnvironmentStack', () => {
  describe('given the staging settings', () => {
    let staging: Template;
    let certificate: Template;
    let email: Template;

    beforeAll(() => {
      ({ main: staging, certificate, email } = synthesize(STAGING));
    });

    it('when the web bucket is made, then public access is blocked and it is encrypted', () => {
      staging.hasResourceProperties('AWS::S3::Bucket', {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        BucketEncryption: Match.objectLike({}),
      });
    });

    it('when a bucket is called without SSL, then the call is refused', () => {
      staging.hasResourceProperties('AWS::S3::BucketPolicy', {
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Effect: 'Deny',
              Condition: { Bool: { 'aws:SecureTransport': 'false' } },
            }),
          ]),
        },
      });
    });

    it('when the web bucket is read, then only CloudFront reads it, through Origin Access Control', () => {
      staging.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
    });

    it('when the web app is called over HTTP, then it redirects to HTTPS', () => {
      staging.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: Match.objectLike({
          DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
        }),
      });
    });

    it('when the API is made, then it runs outside a VPC, with its memory and timeout', () => {
      staging.hasResourceProperties('AWS::Lambda::Function', {
        Description: API_DESCRIPTION,
        Handler: 'index.handler',
        MemorySize: 1024,
        Timeout: 10,
        VpcConfig: Match.absent(),
        Environment: {
          Variables: Match.objectLike({
            APP_ENV: 'staging',
            DB_URL_PARAM: '/emmaworks/staging/database-url',
          }),
        },
      });
    });

    it('when logs are written, then they are kept for 30 days', () => {
      staging.allResourcesProperties('AWS::Logs::LogGroup', { RetentionInDays: 30 });
    });

    it('when a browser sends a CORS preflight, then API Gateway answers it without a token, as no route takes OPTIONS', () => {
      const routeKeys = Object.values(staging.findResources('AWS::ApiGatewayV2::Route')).map(
        (route) => (route as { Properties: { RouteKey: string } }).Properties.RouteKey,
      );

      expect(
        routeKeys.filter((key) => key.startsWith('ANY ') || key.startsWith('OPTIONS ')),
      ).toEqual([]);
    });

    it('when the API is called, then it takes 50 requests per second with bursts of 100', () => {
      staging.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
        DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
      });
    });

    it('when the API is called, then the access log has both request ids, the path and the status, and nothing about the caller', () => {
      const [logGroupId] = Object.keys(staging.findResources('AWS::Logs::LogGroup')).filter((id) =>
        id.startsWith('ApiGatewayAccessLogs'),
      );
      staging.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
        AccessLogSettings: { DestinationArn: { 'Fn::GetAtt': [logGroupId, 'Arn'] } },
      });
      const [stage] = Object.values(staging.findResources('AWS::ApiGatewayV2::Stage')) as {
        Properties: { AccessLogSettings: { Format: string } };
      }[];
      // API Gateway fills in the numbers without quotes.
      const line = stage.Properties.AccessLogSettings.Format.replace(
        /:(\$context\.[A-Za-z.]+)/g,
        ':"$1"',
      );

      expect(JSON.parse(line)).toEqual({
        requestId: '$context.requestId',
        lambdaRequestId: '$context.awsEndpointRequestId',
        method: '$context.httpMethod',
        path: '$context.path',
        status: '$context.status',
        latencyMs: '$context.responseLatency',
        authorizerError: '$context.authorizer.error',
      });
    });

    it('when alarms are listed, then there are 2, each sent to the alarm topic', () => {
      const [topicId] = Object.keys(staging.findResources('AWS::SNS::Topic'));

      staging.resourceCountIs('AWS::CloudWatch::Alarm', 2);
      staging.allResourcesProperties('AWS::CloudWatch::Alarm', {
        AlarmActions: [{ Ref: topicId }],
        TreatMissingData: 'notBreaching',
      });
    });

    it('when the API answers 3 server errors in 5 minutes, then the alarm goes off', () => {
      staging.hasResourceProperties('AWS::CloudWatch::Alarm', {
        Namespace: 'AWS/ApiGateway',
        MetricName: '5xx',
        Statistic: 'Sum',
        Period: 300,
        Threshold: 3,
        ComparisonOperator: 'GreaterThanOrEqualToThreshold',
      });
    });

    it('when a job crashes or a failure is only logged, then the alarm goes off at the first one', () => {
      staging.hasResourceProperties('AWS::CloudWatch::Alarm', {
        Threshold: 1,
        ComparisonOperator: 'GreaterThanOrEqualToThreshold',
        Metrics: Match.arrayWith([
          Match.objectLike({
            MetricStat: Match.objectLike({
              Metric: Match.objectLike({ Namespace: 'AWS/Lambda', MetricName: 'Errors' }),
            }),
          }),
          Match.objectLike({
            MetricStat: Match.objectLike({
              Metric: { Namespace: 'Emmaworks/staging', MetricName: 'LoggedFailures' },
            }),
          }),
        ]),
      });
    });

    it.each([
      ['ApiFunctionLogs', '{ ($.level = "error") && ($.event != "request.failed") }'],
      ['ScheduledJobsLogs', '{ $.level = "error" }'],
    ])('when an error is written to %s, then it is counted', (logGroup, pattern) => {
      const [logGroupId] = Object.keys(staging.findResources('AWS::Logs::LogGroup')).filter((id) =>
        id.startsWith(logGroup),
      );

      staging.hasResourceProperties('AWS::Logs::MetricFilter', {
        LogGroupName: { Ref: logGroupId },
        FilterPattern: pattern,
        MetricTransformations: [
          Match.objectLike({ MetricNamespace: 'Emmaworks/staging', MetricName: 'LoggedFailures' }),
        ],
      });
    });

    it('when an alarm is emailed, then the address comes from Parameter Store', () => {
      const [parameterId] = Object.keys(
        staging.findParameters('*', { Default: '/emmaworks/staging/alarm-email' }),
      );

      staging.hasResourceProperties('AWS::SNS::Subscription', {
        Protocol: 'email',
        Endpoint: { Ref: parameterId },
      });
    });

    it('when the routes are listed, then there is the health route and one per method, 6 in all', () => {
      staging.resourceCountIs('AWS::ApiGatewayV2::Route', 6);
    });

    it('when the health route is called, then it needs no token', () => {
      staging.hasResourceProperties('AWS::ApiGatewayV2::Route', {
        RouteKey: 'GET /health',
        AuthorizationType: 'NONE',
      });
    });

    it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])(
      'when a %s route is called, then it needs a Cognito token',
      (method) => {
        staging.hasResourceProperties('AWS::ApiGatewayV2::Route', {
          RouteKey: `${method} /{proxy+}`,
          AuthorizationType: 'JWT',
        });
      },
    );

    it('when a token is sent, then it is read from the Authorization header', () => {
      staging.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
        AuthorizerType: 'JWT',
        IdentitySource: ['$request.header.Authorization'],
      });
    });

    it('when an account is created, then only Admin creates it, with the email as the user name', () => {
      staging.hasResourceProperties('AWS::Cognito::UserPool', {
        AdminCreateUserConfig: Match.objectLike({ AllowAdminCreateUserOnly: true }),
        UsernameAttributes: ['email'],
        AccountRecoverySetting: {
          RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }],
        },
      });
    });

    it('when a password is set, then it needs 8 characters with upper case, lower case and a number', () => {
      staging.hasResourceProperties('AWS::Cognito::UserPool', {
        Policies: {
          PasswordPolicy: Match.objectLike({
            MinimumLength: 8,
            RequireUppercase: true,
            RequireLowercase: true,
            RequireNumbers: true,
            RequireSymbols: false,
          }),
        },
      });
    });

    it('when a user logs in, then the tokens last 1 hour and nothing says whether the user exists', () => {
      staging.hasResourceProperties('AWS::Cognito::UserPoolClient', {
        GenerateSecret: false,
        PreventUserExistenceErrors: 'ENABLED',
        AccessTokenValidity: 60,
        IdTokenValidity: 60,
      });
    });

    it('when a token is refreshed, then the refresh token rotates, on the Essentials plan', () => {
      staging.hasResourceProperties('AWS::Cognito::UserPool', { UserPoolTier: 'ESSENTIALS' });
      staging.hasResourceProperties('AWS::Cognito::UserPoolClient', {
        RefreshTokenRotation: { Feature: 'ENABLED', RetryGracePeriodSeconds: 10 },
        ExplicitAuthFlows: ['ALLOW_USER_SRP_AUTH'],
      });
    });

    it('when the user groups are listed, then there are 4', () => {
      staging.resourceCountIs('AWS::Cognito::UserPoolGroup', 4);
    });

    it.each(['Admin', 'HR', 'Manager', 'Employee'])(
      'when the user groups are listed, then %s is one of them',
      (groupName) => {
        staging.hasResourceProperties('AWS::Cognito::UserPoolGroup', { GroupName: groupName });
      },
    );

    it('when the API verifies a token, then it uses the user pool', () => {
      staging.hasResourceProperties('AWS::Lambda::Function', {
        Environment: {
          Variables: Match.objectLike({
            COGNITO_USER_POOL_ID: Match.objectLike({ Ref: Match.anyValue() }),
            COGNITO_CLIENT_ID: Match.objectLike({ Ref: Match.anyValue() }),
          }),
        },
      });
    });

    it('when the API reads a parameter, then it reads only its own database parameter', () => {
      staging.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: Match.arrayWith(['ssm:GetParameter']),
              Resource: Match.objectLike({
                'Fn::Join': Match.arrayWith([
                  Match.arrayWith([
                    Match.stringLikeRegexp(':parameter/emmaworks/staging/database-url'),
                  ]),
                ]),
              }),
            }),
          ]),
        },
      });
    });

    it('when the web app is served, then it is on its subdomain with the us-east-1 certificate', () => {
      certificate.hasResourceProperties('AWS::CertificateManager::Certificate', {
        DomainName: 'hrms-staging.emmaworks.store',
        ValidationMethod: 'DNS',
      });
      staging.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: Match.objectLike({
          Aliases: ['hrms-staging.emmaworks.store'],
          ViewerCertificate: Match.objectLike({ SslSupportMethod: 'sni-only' }),
        }),
      });
    });

    it('when the API is served, then it is on its subdomain with its own certificate', () => {
      staging.hasResourceProperties('AWS::CertificateManager::Certificate', {
        DomainName: 'api.hrms-staging.emmaworks.store',
        ValidationMethod: 'DNS',
      });
      staging.hasResourceProperties('AWS::ApiGatewayV2::DomainName', {
        DomainName: 'api.hrms-staging.emmaworks.store',
      });
    });

    it('when a browser calls the API by CORS, then only the web app is allowed', () => {
      staging.hasResourceProperties('AWS::ApiGatewayV2::Api', {
        CorsConfiguration: Match.objectLike({
          AllowOrigins: ['https://hrms-staging.emmaworks.store'],
          MaxAge: 900,
        }),
      });
    });

    it('when the web app runs, then scripts come only from its own files and connections go only to the API and Cognito', () => {
      const [policy] = Object.values(
        staging.findResources('AWS::CloudFront::ResponseHeadersPolicy'),
      ) as {
        Properties: {
          ResponseHeadersPolicyConfig: {
            SecurityHeadersConfig: Record<string, { ContentSecurityPolicy: unknown }>;
          };
        };
      }[];

      const contentSecurityPolicy = renderString(
        policy.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig['ContentSecurityPolicy']
          .ContentSecurityPolicy,
      );

      expect(contentSecurityPolicy).toMatch(
        /script-src 'self';.*connect-src 'self' https:\/\/api\.hrms-staging\.emmaworks\.store https:\/\/cognito-idp\.ap-southeast-1\.amazonaws\.com https:\/\/dataplane\.rum\.ap-southeast-1\.amazonaws\.com https:\/\/<ref>;.*frame-ancestors 'none'/,
      );
    });

    it('when the web app is served, then the security headers are sent', () => {
      staging.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
        ResponseHeadersPolicyConfig: Match.objectLike({
          SecurityHeadersConfig: Match.objectLike({
            ContentSecurityPolicy: Match.objectLike({ Override: true }),
            StrictTransportSecurity: Match.objectLike({ AccessControlMaxAgeSec: 31536000 }),
            FrameOptions: { FrameOption: 'DENY', Override: true },
            ContentTypeOptions: { Override: true },
          }),
        }),
      });
      staging.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: Match.objectLike({
          DefaultCacheBehavior: Match.objectLike({ ResponseHeadersPolicyId: Match.anyValue() }),
        }),
      });
    });

    it('when the web app reports an error, then the monitor takes it without credentials, cookies or a copy in the logs', () => {
      staging.hasResourceProperties('AWS::RUM::AppMonitor', {
        Name: 'Emmaworks-Staging',
        Domain: 'hrms-staging.emmaworks.store',
        CwLogEnabled: false,
        AppMonitorConfiguration: { AllowCookies: false, SessionSampleRate: 1 },
        DeobfuscationConfiguration: {
          JavaScriptSourceMaps: { Status: 'ENABLED', S3Uri: Match.anyValue() },
        },
      });
      const [monitor] = Object.values(staging.findResources('AWS::RUM::AppMonitor')) as {
        Properties: { ResourcePolicy: { PolicyDocument: unknown } };
      }[];
      const policy = renderString(monitor.Properties.ResourcePolicy.PolicyDocument);

      expect(policy).toContain('"Action":"rum:PutRumEvents"');
      expect(policy).toContain(':appmonitor/Emmaworks-Staging"');
    });

    it('when the web app is deployed, then its source maps go to the private bucket and not to the public site', () => {
      const resources = Object.values(staging.findResources('Custom::CDKBucketDeployment')) as {
        Properties: unknown;
      }[];
      const deployments = resources.map(({ Properties }) => Properties);

      expect(deployments).toHaveLength(2);
      expect(deployments).toContainEqual(expect.objectContaining({ Exclude: ['*.map'] }));
      expect(deployments).toContainEqual(
        expect.objectContaining({
          Exclude: ['*'],
          Include: ['*.map'],
          Prune: false,
          DestinationBucketKeyPrefix: 'web',
        }),
      );
    });

    it('when RUM reads the source maps, then only the monitor of this stack may', () => {
      staging.hasResourceProperties('AWS::S3::BucketPolicy', {
        PolicyDocument: Match.objectLike({
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: ['s3:GetObject', 's3:ListBucket'],
              Principal: { Service: 'rum.amazonaws.com' },
              Condition: {
                StringEquals: {
                  'aws:SourceAccount': '123456789012',
                  'aws:SourceArn': Match.anyValue(),
                },
              },
            }),
          ]),
        }),
      });
    });

    it('when a resource is made, then it is tagged with project, environment and managed-by', () => {
      staging.hasResourceProperties('AWS::S3::Bucket', {
        Tags: Match.arrayWith([
          { Key: 'environment', Value: 'staging' },
          { Key: 'managed-by', Value: 'cdk' },
          { Key: 'project', Value: 'emmaworks-hrms' },
        ]),
      });
    });

    it('when the company domain is set up in SES, then it is verified with Easy DKIM', () => {
      email.hasResourceProperties('AWS::SES::EmailIdentity', {
        EmailIdentity: 'emmaworks.store',
        DkimSigningAttributes: Match.absent(),
      });
      expect(
        Object.keys(email.findOutputs('*')).filter((key) => key.startsWith('DkimRecord')),
      ).toHaveLength(3);
    });

    it('when Cognito sends its own emails, then they go through the SES identity', () => {
      staging.hasResourceProperties('AWS::Cognito::UserPool', {
        EmailConfiguration: Match.objectLike({
          EmailSendingAccount: 'DEVELOPER',
          From: 'Emmaworks HRMS <no-reply@emmaworks.store>',
          SourceArn: Match.objectLike({
            'Fn::Join': Match.arrayWith([
              Match.arrayWith([Match.stringLikeRegexp(':identity/emmaworks.store')]),
            ]),
          }),
        }),
      });
    });

    it('when the API manages users, then only those of its own pool', () => {
      staging.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: Match.arrayWith([
                'cognito-idp:AdminCreateUser',
                'cognito-idp:AdminDisableUser',
              ]),
              Resource: Match.objectLike({ 'Fn::GetAtt': Match.arrayWith(['Arn']) }),
            }),
          ]),
        },
      });
    });

    it('when the API sends email, then only from the SES identity', () => {
      staging.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: Match.arrayWith(['ses:SendEmail']),
              Resource: Match.objectLike({
                'Fn::Join': Match.arrayWith([
                  Match.arrayWith([Match.stringLikeRegexp(':identity/emmaworks.store')]),
                ]),
              }),
            }),
          ]),
        },
      });
    });

    it('when the API writes emails, then it has the sender address and the web app address', () => {
      staging.hasResourceProperties('AWS::Lambda::Function', {
        Description: API_DESCRIPTION,
        Environment: {
          Variables: Match.objectLike({
            SES_FROM_ADDRESS: 'no-reply@emmaworks.store',
            APP_WEB_URL: 'https://hrms-staging.emmaworks.store',
          }),
        },
      });
    });

    it('when documents are stored, then their bucket is private and encrypted', () => {
      const bucket = findDocumentsBucket(staging);

      expect(bucket['PublicAccessBlockConfiguration']).toEqual({
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      });
      expect(bucket['BucketEncryption']).toBeDefined();
    });

    it('when a browser reaches the documents bucket by CORS, then only the web app is allowed', () => {
      const bucket = findDocumentsBucket(staging);

      expect(bucket['CorsConfiguration']).toEqual({
        CorsRules: [
          expect.objectContaining({
            AllowedOrigins: ['https://hrms-staging.emmaworks.store'],
            AllowedMethods: ['POST', 'GET'],
          }),
        ],
      });
    });

    it('when documents change, then they are versioned, unused uploads and exports go after 1 day and old versions after 30 days', () => {
      const bucket = findDocumentsBucket(staging);

      expect(bucket['VersioningConfiguration']).toEqual({ Status: 'Enabled' });
      expect(bucket['LifecycleConfiguration']).toEqual({
        Rules: [
          expect.objectContaining({
            Prefix: 'uploads/',
            ExpirationInDays: 1,
            NoncurrentVersionExpiration: { NoncurrentDays: 1 },
            Status: 'Enabled',
          }),
          expect.objectContaining({
            Prefix: 'exports/',
            ExpirationInDays: 1,
            NoncurrentVersionExpiration: { NoncurrentDays: 1 },
            Status: 'Enabled',
          }),
          expect.objectContaining({
            NoncurrentVersionExpiration: { NoncurrentDays: 30 },
            ExpiredObjectDeleteMarker: true,
            Status: 'Enabled',
          }),
        ],
      });
    });

    it('when the API starts, then it has the documents bucket and the column encryption key', () => {
      staging.hasResourceProperties('AWS::Lambda::Function', {
        Description: API_DESCRIPTION,
        Environment: {
          Variables: Match.objectLike({
            COLUMN_KEY_PARAM: '/emmaworks/staging/column-encryption-key',
            DOCUMENTS_BUCKET: Match.anyValue(),
          }),
        },
      });
    });

    it('when the jobs start, then they have the documents bucket but no column encryption key', () => {
      staging.hasResourceProperties('AWS::Lambda::Function', {
        Description: JOBS_DESCRIPTION,
        Environment: {
          Variables: Match.objectLike({
            COLUMN_KEY_PARAM: Match.absent(),
            DOCUMENTS_BUCKET: Match.anyValue(),
          }),
        },
      });
    });

    it('when the column encryption key is read, then only the API may read it', () => {
      const keyReaders = Object.values(staging.findResources('AWS::IAM::Policy')).filter((policy) =>
        JSON.stringify(policy).includes('column-encryption-key'),
      );

      expect(keyReaders).toHaveLength(1);
      expect(JSON.stringify(keyReaders[0])).toContain('ApiFunction');
    });

    it('when the jobs are made, then they run outside a VPC, with a 5-minute timeout and the database parameter', () => {
      staging.hasResourceProperties('AWS::Lambda::Function', {
        Description: JOBS_DESCRIPTION,
        Timeout: 300,
        VpcConfig: Match.absent(),
        Environment: {
          Variables: Match.objectLike({ DB_URL_PARAM: '/emmaworks/staging/database-url' }),
        },
      });
    });

    it.each([
      ['cleanup', 'daily at 01:00', 'cron(0 1 * * ? *)'],
      ['approval-reminder', 'daily at 08:00', 'cron(0 8 * * ? *)'],
      ['checkout-reminder', 'daily at 20:00', 'cron(0 20 * * ? *)'],
      ['leave-yearly', 'at 00:05 on 1 January', 'cron(5 0 1 1 ? *)'],
    ])(
      'when the %s job is scheduled, then it runs %s Asia/Ho_Chi_Minh',
      (job, _when, expression) => {
        staging.hasResourceProperties('AWS::Scheduler::Schedule', {
          ScheduleExpression: expression,
          ScheduleExpressionTimezone: 'Asia/Ho_Chi_Minh',
          Target: Match.objectLike({ Input: JSON.stringify({ job }) }),
        });
      },
    );

    it('when the jobs send email, then they use the verified SES identity', () => {
      const jobRoleId = Object.keys(staging.findResources('AWS::IAM::Role')).find((id) =>
        id.includes('ScheduledJobs'),
      );

      const hasSesGrant = Object.values(staging.findResources('AWS::IAM::Policy')).some(
        (policy) =>
          JSON.stringify(policy).includes(jobRoleId ?? 'none') &&
          JSON.stringify(policy).includes('ses:SendEmail'),
      );

      expect(jobRoleId).toBeDefined();
      expect(hasSesGrant).toBe(true);
    });
  });

  describe('given production settings', () => {
    let production: Template;

    beforeAll(() => {
      production = synthesize(PRODUCTION_LIKE).main;
    });

    it.each(['AWS::S3::Bucket', 'AWS::Logs::LogGroup', 'AWS::Cognito::UserPool'])(
      'when the stack is deleted, then %s is kept',
      (type) => {
        production.hasResource(type, { DeletionPolicy: 'Retain' });
      },
    );

    it('when the user pool is deleted, then deletion protection refuses it', () => {
      production.hasResourceProperties('AWS::Cognito::UserPool', { DeletionProtection: 'ACTIVE' });
    });
  });
});
