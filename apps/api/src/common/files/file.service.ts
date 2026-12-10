import { Inject, Injectable } from '@nestjs/common';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';

/** Pre-signed URLs expire after 5 minutes (NFR-13). */
export const LINK_VALID_SECONDS = 5 * 60;

/** A form the browser posts a file with, straight to S3. */
export interface UploadForm {
  readonly url: string;
  readonly fields: Readonly<Record<string, string>>;
}

export interface StoredFile {
  readonly sizeBytes: number;
  readonly contentType: string;
}

/** `attachment` with the file name, readable by browsers for any language (RFC 6266). */
function toContentDisposition(fileName: string): string {
  const ascii = fileName
    .normalize('NFD')
    .replace(/[^\x20-\x7e]/g, '')
    .replaceAll('"', '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/**
 * HLD C3 "File Service": files go straight between the browser and S3 with pre-signed URLs;
 * the API only signs, checks, moves and deletes them. S3 in the app; a fake in tests.
 */
export abstract class FileService {
  /** A form for one file at `key`, of this content type and at most `maxBytes`. */
  abstract createUploadForm(
    key: string,
    contentType: string,
    maxBytes: number,
  ): Promise<UploadForm>;
  /** Size and type of a stored file; null if there is none. */
  abstract findFile(key: string): Promise<StoredFile | null>;
  abstract moveFile(from: string, to: string): Promise<void>;
  /** A link that downloads the file under `fileName`. */
  abstract createDownloadUrl(key: string, fileName: string): Promise<string>;
  abstract deleteFile(key: string): Promise<void>;
  /** Deletes every file whose key starts with `prefix`. */
  abstract deleteFolder(prefix: string): Promise<void>;
}

@Injectable()
export class S3FileService extends FileService {
  private readonly client = new S3Client({});

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
  }

  async createUploadForm(key: string, contentType: string, maxBytes: number): Promise<UploadForm> {
    const { url, fields } = await createPresignedPost(this.client, {
      Bucket: this.config.documentsBucket,
      Key: key,
      // S3 itself refuses another type or a larger file.
      Conditions: [
        ['content-length-range', 1, maxBytes],
        ['eq', '$Content-Type', contentType],
      ],
      Fields: { 'Content-Type': contentType },
      Expires: LINK_VALID_SECONDS,
    });
    return { url, fields };
  }

  async findFile(key: string): Promise<StoredFile | null> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.config.documentsBucket, Key: key }),
      );
      return { sizeBytes: head.ContentLength ?? 0, contentType: head.ContentType ?? '' };
    } catch (error) {
      if (error instanceof NotFound) {
        return null;
      }
      throw error;
    }
  }

  async moveFile(from: string, to: string): Promise<void> {
    const bucket = this.config.documentsBucket;
    await this.client.send(
      new CopyObjectCommand({ Bucket: bucket, CopySource: `${bucket}/${from}`, Key: to }),
    );
    await this.deleteFile(from);
  }

  createDownloadUrl(key: string, fileName: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.config.documentsBucket,
        Key: key,
        ResponseContentDisposition: toContentDisposition(fileName),
      }),
      { expiresIn: LINK_VALID_SECONDS },
    );
  }

  async deleteFile(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.config.documentsBucket, Key: key }),
    );
  }

  async deleteFolder(prefix: string): Promise<void> {
    const bucket = this.config.documentsBucket;
    let continuationToken: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );
      const keys = (page.Contents ?? []).flatMap(({ Key }) => (Key === undefined ? [] : [{ Key }]));
      if (keys.length > 0) {
        await this.client.send(
          new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys, Quiet: true } }),
        );
      }
      continuationToken = page.NextContinuationToken;
    } while (continuationToken !== undefined);
  }
}
