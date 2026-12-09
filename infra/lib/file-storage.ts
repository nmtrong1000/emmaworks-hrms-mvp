import { Duration } from 'aws-cdk-lib';
import { IGrantable } from 'aws-cdk-lib/aws-iam';
import { BlockPublicAccess, Bucket, BucketEncryption, HttpMethods } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { EnvironmentSettings } from './config';

export interface FileStorageProps {
  readonly settings: EnvironmentSettings;
}

/** Prefix of files the browser has uploaded and the API has not checked yet. */
export const UPLOADS_PREFIX = 'uploads/';

/** Days a deleted or replaced file can still be restored (ADR 0018). */
export const DELETED_FILE_DAYS = 30;

/**
 * HLD C2 "File Storage": employee documents in a private, encrypted, versioned bucket (NFR-12).
 * The browser uploads and downloads with pre-signed URLs; only the API signs them.
 */
export class FileStorage extends Construct {
  readonly bucket: Bucket;

  constructor(scope: Construct, id: string, props: FileStorageProps) {
    super(scope, id);

    const { settings } = props;
    this.bucket = new Bucket(this, 'DocumentsBucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      // A delete keeps the file as an older version, so a mistake can be undone (ADR 0018).
      versioned: true,
      removalPolicy: settings.dataRemovalPolicy,
      autoDeleteObjects: settings.name !== 'production',
      // The browser posts uploads and reads downloads straight from S3.
      cors: [
        {
          allowedOrigins: [`https://${settings.webDomainName}`],
          allowedMethods: [HttpMethods.POST, HttpMethods.GET],
          allowedHeaders: ['*'],
          maxAge: 900,
        },
      ],
      lifecycleRules: [
        // Uploads the API never confirmed or already moved (docs/phases/P4_EMPLOYEE_SELF_SERVICE.md,
        // DESIGN), older versions included: they were never on a profile.
        {
          id: 'DeleteUnconfirmedUploads',
          prefix: UPLOADS_PREFIX,
          expiration: Duration.days(1),
          noncurrentVersionExpiration: Duration.days(1),
        },
        // A deleted document stays restorable for DELETED_FILE_DAYS, then is gone for good
        // (ADR 0018); markers left by deletes go once nothing is behind them.
        {
          id: 'DeleteOldVersions',
          noncurrentVersionExpiration: Duration.days(DELETED_FILE_DAYS),
          expiredObjectDeleteMarker: true,
        },
      ],
    });
  }

  /** Lets the API sign uploads and downloads, and check, move and delete documents. */
  grantDocumentAccess(grantee: IGrantable): void {
    this.bucket.grantReadWrite(grantee);
    this.bucket.grantDelete(grantee);
  }

  /** Lets the clean-up job find and delete the documents of an employee it deletes. */
  grantCleanup(grantee: IGrantable): void {
    this.bucket.grantRead(grantee);
    this.bucket.grantDelete(grantee);
  }
}
