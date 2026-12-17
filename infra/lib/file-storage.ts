import { Duration } from 'aws-cdk-lib';
import { IGrantable } from 'aws-cdk-lib/aws-iam';
import { BlockPublicAccess, Bucket, BucketEncryption, HttpMethods } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { EnvironmentSettings } from './config';

export interface FileStorageProps {
  readonly settings: EnvironmentSettings;
}

export const UPLOADS_PREFIX = 'uploads/';

export const EXPORTS_PREFIX = 'exports/';

export const DELETED_FILE_DAYS = 30;

export class FileStorage extends Construct {
  readonly bucket: Bucket;

  constructor(scope: Construct, id: string, props: FileStorageProps) {
    super(scope, id);

    const { settings } = props;
    this.bucket = new Bucket(this, 'DocumentsBucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      // A delete keeps the file as an older version, so a mistake can be undone.
      versioned: true,
      removalPolicy: settings.dataRemovalPolicy,
      autoDeleteObjects: settings.name !== 'production',
      cors: [
        {
          allowedOrigins: [`https://${settings.webDomainName}`],
          allowedMethods: [HttpMethods.POST, HttpMethods.GET],
          allowedHeaders: ['*'],
          maxAge: 900,
        },
      ],
      lifecycleRules: [
        // Uploads the API never confirmed or already moved, older versions included: they were
        // never on a profile.
        {
          id: 'DeleteUnconfirmedUploads',
          prefix: UPLOADS_PREFIX,
          expiration: Duration.days(1),
          noncurrentVersionExpiration: Duration.days(1),
        },
        // An export holds the working times of every employee and can be built again.
        {
          id: 'DeleteExports',
          prefix: EXPORTS_PREFIX,
          expiration: Duration.days(1),
          noncurrentVersionExpiration: Duration.days(1),
        },
        // A deleted document stays restorable for DELETED_FILE_DAYS, then is gone for good;
        // markers left by deletes go once nothing is behind them.
        {
          id: 'DeleteOldVersions',
          noncurrentVersionExpiration: Duration.days(DELETED_FILE_DAYS),
          expiredObjectDeleteMarker: true,
        },
      ],
    });
  }

  grantDocumentAccess(grantee: IGrantable): void {
    this.bucket.grantReadWrite(grantee);
    this.bucket.grantDelete(grantee);
  }

  grantCleanup(grantee: IGrantable): void {
    this.bucket.grantRead(grantee);
    this.bucket.grantDelete(grantee);
  }
}
