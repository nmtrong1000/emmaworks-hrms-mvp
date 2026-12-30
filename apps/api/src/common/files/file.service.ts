import { Inject, Injectable } from '@nestjs/common';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';

export const LINK_VALID_SECONDS = 5 * 60;

/** The most files S3 deletes in one call. */
const DELETE_BATCH_SIZE = 1000;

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

export abstract class FileService {
  abstract createUploadForm(
    key: string,
    contentType: string,
    maxBytes: number,
  ): Promise<UploadForm>;
  abstract saveFile(key: string, contentType: string, content: Buffer): Promise<void>;
  abstract readFile(key: string): Promise<Buffer>;
  abstract findFile(key: string): Promise<StoredFile | null>;
  abstract moveFile(from: string, to: string): Promise<void>;
  abstract createDownloadUrl(key: string, fileName: string): Promise<string>;
  abstract deleteFile(key: string): Promise<void>;
  abstract deleteFiles(keys: readonly string[]): Promise<void>;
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

  async saveFile(key: string, contentType: string, content: Buffer): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.documentsBucket,
        Key: key,
        ContentType: contentType,
        Body: content,
      }),
    );
  }

  async readFile(key: string): Promise<Buffer> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.config.documentsBucket, Key: key }),
    );
    if (Body === undefined) {
      throw new Error(`The file ${key} came back without a body`);
    }
    return Buffer.from(await Body.transformToByteArray());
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

  async deleteFiles(keys: readonly string[]): Promise<void> {
    for (let start = 0; start < keys.length; start += DELETE_BATCH_SIZE) {
      const { Errors = [] } = await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.config.documentsBucket,
          Delete: {
            Objects: keys.slice(start, start + DELETE_BATCH_SIZE).map((Key) => ({ Key })),
            Quiet: true,
          },
        }),
      );
      // S3 answers 200 even when it could not delete some of the files.
      if (Errors.length > 0) {
        throw new Error(`S3 did not delete ${Errors.length} files: ${Errors[0].Code ?? 'unknown'}`);
      }
    }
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
