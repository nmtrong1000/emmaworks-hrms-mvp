import { Stack } from 'aws-cdk-lib';
import {
  Effect,
  PolicyDocument,
  PolicyStatement,
  ServicePrincipal,
  StarPrincipal,
} from 'aws-cdk-lib/aws-iam';
import { CfnAppMonitor } from 'aws-cdk-lib/aws-rum';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import { Construct } from 'constructs';
import { EnvironmentSettings } from './config';

export interface WebMonitoringProps {
  readonly settings: EnvironmentSettings;
}

/** Must match RELEASE_ID in the web app's RUM client. One id is enough: built files have a hash in their name. */
const SOURCE_MAPS_RELEASE_ID = 'web';

/** CloudWatch RUM: receives the JavaScript errors of the web app. */
export class WebMonitoring extends Construct {
  readonly appMonitor: CfnAppMonitor;
  private readonly sourceMapsBucket: Bucket;

  constructor(scope: Construct, id: string, props: WebMonitoringProps) {
    super(scope, id);

    const { settings } = props;
    const appMonitorName = settings.stackName;
    const appMonitorArn = Stack.of(this).formatArn({
      service: 'rum',
      resource: 'appmonitor',
      resourceName: appMonitorName,
    });

    this.sourceMapsBucket = new Bucket(this, 'SourceMapsBucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: settings.dataRemovalPolicy,
      autoDeleteObjects: settings.name !== 'production',
    });
    this.sourceMapsBucket.addToResourcePolicy(
      new PolicyStatement({
        principals: [new ServicePrincipal('rum.amazonaws.com')],
        actions: ['s3:GetObject', 's3:ListBucket'],
        resources: [this.sourceMapsBucket.bucketArn, this.sourceMapsBucket.arnForObjects('*')],
        conditions: {
          StringEquals: {
            'aws:SourceAccount': Stack.of(this).account,
            'aws:SourceArn': appMonitorArn,
          },
        },
      }),
    );

    // Errors before login must arrive too, so the browser sends them without credentials.
    const anyoneMaySend = new PolicyDocument({
      statements: [
        new PolicyStatement({
          effect: Effect.ALLOW,
          principals: [new StarPrincipal()],
          actions: ['rum:PutRumEvents'],
          resources: [appMonitorArn],
        }),
      ],
    });
    this.appMonitor = new CfnAppMonitor(this, 'AppMonitor', {
      name: appMonitorName,
      domain: settings.webDomainName,
      cwLogEnabled: false,
      appMonitorConfiguration: { allowCookies: false, sessionSampleRate: 1 },
      resourcePolicy: { policyDocument: Stack.of(this).toJsonString(anyoneMaySend) },
      deobfuscationConfiguration: {
        javaScriptSourceMaps: { status: 'ENABLED', s3Uri: this.sourceMapsBucket.s3UrlForObject() },
      },
    });
    this.appMonitor.node.addDependency(this.sourceMapsBucket);
  }

  deploySourceMaps(buildPath: string): void {
    new BucketDeployment(this, 'SourceMapsDeployment', {
      sources: [Source.asset(buildPath)],
      destinationBucket: this.sourceMapsBucket,
      destinationKeyPrefix: SOURCE_MAPS_RELEASE_ID,
      exclude: ['*'],
      include: ['*.map'],
      // Open tabs still run the previous build.
      prune: false,
      memoryLimit: 512,
    });
  }
}
