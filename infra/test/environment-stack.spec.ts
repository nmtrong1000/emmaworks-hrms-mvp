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

/** A CloudFormation string, with each reference to another resource written as <ref>. */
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

/** The documents bucket: the only bucket with a lifecycle rule. */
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

describe('EnvironmentStack', () => {
  const { main: staging, certificate, email } = synthesize(STAGING);

  it('blocks public access to the web bucket, enforces SSL and encrypts it', () => {
    staging.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: Match.objectLike({}),
    });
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

  it('lets only CloudFront read the web bucket, through Origin Access Control', () => {
    staging.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
    staging.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
      }),
    });
  });

  it('keeps data-holding resources in production', () => {
    const production = synthesize(PRODUCTION_LIKE).main;
    production.hasResource('AWS::S3::Bucket', { DeletionPolicy: 'Retain' });
    production.hasResource('AWS::Logs::LogGroup', { DeletionPolicy: 'Retain' });
    production.hasResource('AWS::Cognito::UserPool', {
      DeletionPolicy: 'Retain',
      Properties: Match.objectLike({ DeletionProtection: 'ACTIVE' }),
    });
  });

  it('runs the API outside a VPC, with memory, timeout and 30-day log retention', () => {
    staging.hasResourceProperties('AWS::Lambda::Function', {
      Description: 'HTTP API (NestJS): every route behind API Gateway',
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
    staging.hasResourceProperties('AWS::Logs::LogGroup', { RetentionInDays: 30 });
  });

  it('leaves the CORS preflight to API Gateway: no route takes OPTIONS, so it needs no token', () => {
    const routeKeys = Object.values(staging.findResources('AWS::ApiGatewayV2::Route')).map(
      (route) => (route as { Properties: { RouteKey: string } }).Properties.RouteKey,
    );
    expect(routeKeys.filter((key) => key.startsWith('ANY ') || key.startsWith('OPTIONS '))).toEqual(
      [],
    );
  });

  it('limits the API to 50 requests per second with bursts of 100', () => {
    staging.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
    });
  });

  it('needs a Cognito token on every API route except the health route', () => {
    staging.resourceCountIs('AWS::ApiGatewayV2::Route', 6);
    staging.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'GET /health',
      AuthorizationType: 'NONE',
    });
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      staging.hasResourceProperties('AWS::ApiGatewayV2::Route', {
        RouteKey: `${method} /{proxy+}`,
        AuthorizationType: 'JWT',
      });
    }
    staging.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
      AuthorizerType: 'JWT',
      IdentitySource: ['$request.header.Authorization'],
    });
  });

  it('lets only Admin create accounts, with the password rules and 1-hour tokens', () => {
    staging.hasResourceProperties('AWS::Cognito::UserPool', {
      AdminCreateUserConfig: Match.objectLike({ AllowAdminCreateUserOnly: true }),
      UsernameAttributes: ['email'],
      Policies: {
        PasswordPolicy: Match.objectLike({
          MinimumLength: 8,
          RequireUppercase: true,
          RequireLowercase: true,
          RequireNumbers: true,
          RequireSymbols: false,
        }),
      },
      AccountRecoverySetting: {
        RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }],
      },
    });
    staging.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      GenerateSecret: false,
      PreventUserExistenceErrors: 'ENABLED',
      AccessTokenValidity: 60,
      IdTokenValidity: 60,
    });
  });

  it('rotates the refresh token on every refresh, on the Essentials plan (ADR 0015)', () => {
    staging.hasResourceProperties('AWS::Cognito::UserPool', { UserPoolTier: 'ESSENTIALS' });
    staging.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      RefreshTokenRotation: { Feature: 'ENABLED', RetryGracePeriodSeconds: 10 },
      ExplicitAuthFlows: ['ALLOW_USER_SRP_AUTH'],
    });
  });

  it('has exactly the Admin, HR and Employee groups', () => {
    staging.resourceCountIs('AWS::Cognito::UserPoolGroup', 3);
    for (const groupName of ['Admin', 'HR', 'Employee']) {
      staging.hasResourceProperties('AWS::Cognito::UserPoolGroup', { GroupName: groupName });
    }
  });

  it('gives the API the user pool it verifies tokens against', () => {
    staging.hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          COGNITO_USER_POOL_ID: Match.objectLike({ Ref: Match.anyValue() }),
          COGNITO_CLIENT_ID: Match.objectLike({ Ref: Match.anyValue() }),
        }),
      },
    });
  });

  it('lets the API read only its own database parameter', () => {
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

  it('serves the web app on its subdomain with the us-east-1 certificate', () => {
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

  it('serves the API on its subdomain and allows only the web app by CORS', () => {
    staging.hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'api.hrms-staging.emmaworks.store',
      ValidationMethod: 'DNS',
    });
    staging.hasResourceProperties('AWS::ApiGatewayV2::DomainName', {
      DomainName: 'api.hrms-staging.emmaworks.store',
    });
    staging.hasResourceProperties('AWS::ApiGatewayV2::Api', {
      CorsConfiguration: Match.objectLike({
        AllowOrigins: ['https://hrms-staging.emmaworks.store'],
        MaxAge: 900,
      }),
    });
  });

  it('sends security headers with the web app; scripts only from its own files', () => {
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
    // The browser also posts uploads to the documents bucket, and to nothing else.
    expect(contentSecurityPolicy).toMatch(
      /script-src 'self';.*connect-src 'self' https:\/\/api\.hrms-staging\.emmaworks\.store https:\/\/cognito-idp\.ap-southeast-1\.amazonaws\.com https:\/\/<ref>;.*frame-ancestors 'none'/,
    );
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

  it('tags every resource with project, environment and managed-by', () => {
    staging.hasResourceProperties('AWS::S3::Bucket', {
      Tags: Match.arrayWith([
        { Key: 'environment', Value: 'staging' },
        { Key: 'managed-by', Value: 'cdk' },
        { Key: 'project', Value: 'emmaworks-hrms' },
      ]),
    });
  });

  it('verifies the company domain in SES with Easy DKIM', () => {
    email.hasResourceProperties('AWS::SES::EmailIdentity', {
      EmailIdentity: 'emmaworks.store',
      DkimSigningAttributes: Match.absent(),
    });
    // The three CNAME records to add in GoDaddy.
    expect(
      Object.keys(email.findOutputs('*')).filter((key) => key.startsWith('DkimRecord')),
    ).toHaveLength(3);
  });

  it("sends Cognito's own emails through the SES identity", () => {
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

  it('lets the API manage users of its own pool and send email only from the SES identity', () => {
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
    staging.hasResourceProperties('AWS::Lambda::Function', {
      MemorySize: 1024,
      Environment: {
        Variables: Match.objectLike({
          SES_FROM_ADDRESS: 'no-reply@emmaworks.store',
          APP_WEB_URL: 'https://hrms-staging.emmaworks.store',
        }),
      },
    });
  });

  it('keeps documents in a private, encrypted bucket that only the web app reaches by CORS', () => {
    const bucket = findDocumentsBucket(staging);
    expect(bucket['PublicAccessBlockConfiguration']).toEqual({
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    });
    expect(bucket['BucketEncryption']).toBeDefined();
    expect(bucket['CorsConfiguration']).toEqual({
      CorsRules: [
        expect.objectContaining({
          AllowedOrigins: ['https://hrms-staging.emmaworks.store'],
          AllowedMethods: ['POST', 'GET'],
        }),
      ],
    });
    // A delete keeps an older version for 30 days (ADR 0018); unconfirmed uploads go after a day.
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
          NoncurrentVersionExpiration: { NoncurrentDays: 30 },
          ExpiredObjectDeleteMarker: true,
          Status: 'Enabled',
        }),
      ],
    });
  });

  it('gives the API the documents bucket and the column encryption key; the jobs get no key', () => {
    staging.hasResourceProperties('AWS::Lambda::Function', {
      Description: 'HTTP API (NestJS): every route behind API Gateway',
      Environment: {
        Variables: Match.objectLike({
          COLUMN_KEY_PARAM: '/emmaworks/staging/column-encryption-key',
          DOCUMENTS_BUCKET: Match.anyValue(),
        }),
      },
    });
    staging.hasResourceProperties('AWS::Lambda::Function', {
      Description:
        'Daily jobs: data clean-up and missing check-out reminders, run by EventBridge Scheduler',
      Environment: {
        Variables: Match.objectLike({
          COLUMN_KEY_PARAM: Match.absent(),
          DOCUMENTS_BUCKET: Match.anyValue(),
        }),
      },
    });
    const keyReaders = Object.values(staging.findResources('AWS::IAM::Policy')).filter((policy) =>
      JSON.stringify(policy).includes('column-encryption-key'),
    );
    expect(keyReaders).toHaveLength(1);
    expect(JSON.stringify(keyReaders[0])).toContain('ApiFunction');
  });

  it('runs the clean-up job daily at 01:00 Asia/Ho_Chi_Minh', () => {
    staging.hasResourceProperties('AWS::Lambda::Function', {
      Description:
        'Daily jobs: data clean-up and missing check-out reminders, run by EventBridge Scheduler',
      Timeout: 300,
      VpcConfig: Match.absent(),
      Environment: {
        Variables: Match.objectLike({ DB_URL_PARAM: '/emmaworks/staging/database-url' }),
      },
    });
    staging.hasResourceProperties('AWS::Scheduler::Schedule', {
      ScheduleExpression: 'cron(0 1 * * ? *)',
      ScheduleExpressionTimezone: 'Asia/Ho_Chi_Minh',
      Target: Match.objectLike({ Input: JSON.stringify({ job: 'cleanup' }) }),
    });
  });

  it('runs the missing-check-out reminder daily at 20:00 Asia/Ho_Chi_Minh', () => {
    staging.hasResourceProperties('AWS::Scheduler::Schedule', {
      ScheduleExpression: 'cron(0 20 * * ? *)',
      ScheduleExpressionTimezone: 'Asia/Ho_Chi_Minh',
      Target: Match.objectLike({ Input: JSON.stringify({ job: 'checkout-reminder' }) }),
    });
  });

  it('grants annual leave at 00:05 on 1 January Asia/Ho_Chi_Minh', () => {
    staging.hasResourceProperties('AWS::Scheduler::Schedule', {
      ScheduleExpression: 'cron(5 0 1 1 ? *)',
      ScheduleExpressionTimezone: 'Asia/Ho_Chi_Minh',
      Target: Match.objectLike({ Input: JSON.stringify({ job: 'leave-yearly' }) }),
    });
  });

  it('lets the scheduled jobs function send email from the verified SES identity', () => {
    const job = Object.values(staging.findResources('AWS::Lambda::Function')).find((resource) =>
      JSON.stringify(resource).includes(
        'Daily jobs: data clean-up and missing check-out reminders, run by EventBridge Scheduler',
      ),
    );
    expect(job).toBeDefined();
    const jobRoleId = Object.keys(staging.findResources('AWS::IAM::Role')).find((id) =>
      id.includes('ScheduledJobs'),
    );
    expect(jobRoleId).toBeDefined();
    const hasSesGrant = Object.values(staging.findResources('AWS::IAM::Policy')).some(
      (policy) =>
        JSON.stringify(policy).includes(jobRoleId ?? '') &&
        JSON.stringify(policy).includes('ses:SendEmail'),
    );
    expect(hasSesGrant).toBe(true);
  });
});
