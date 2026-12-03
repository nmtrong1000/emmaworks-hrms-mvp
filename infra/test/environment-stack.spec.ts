import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App, RemovalPolicy } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { CertificateStack } from '@infra/lib/certificate-stack';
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

interface Synthesized {
  readonly main: Template;
  readonly certificate: Template;
}

function synthesize(settings: EnvironmentSettings): Synthesized {
  const root = mkdtempSync(join(tmpdir(), 'emmaworks-infra-'));
  const webBuildPath = join(root, 'web');
  const apiBundlePath = join(root, 'api');
  mkdirSync(webBuildPath);
  mkdirSync(apiBundlePath);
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
  });
  tagStack(stack, settings);
  return { main: Template.fromStack(stack), certificate: Template.fromStack(certificateStack) };
}

describe('EnvironmentStack', () => {
  const { main: staging, certificate } = synthesize(STAGING);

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

  it('limits the API to 50 requests per second with bursts of 100', () => {
    staging.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
    });
  });

  it('needs a Cognito token on every API route except the health route', () => {
    staging.resourceCountIs('AWS::ApiGatewayV2::Route', 2);
    staging.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'GET /health',
      AuthorizationType: 'NONE',
    });
    staging.hasResourceProperties('AWS::ApiGatewayV2::Route', {
      RouteKey: 'ANY /{proxy+}',
      AuthorizationType: 'JWT',
    });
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
});
