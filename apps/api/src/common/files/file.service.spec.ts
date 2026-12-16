import type { AppConfig } from '@api/common/config/app-config';
import { S3FileService } from './file.service';

const NOW = new Date('2027-03-10T09:00:00+07:00');

let service: S3FileService;

/** Signing happens locally: no call goes to S3. */
beforeEach(() => {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'queueMicrotask'],
  });
  process.env['AWS_REGION'] = 'ap-southeast-1';
  process.env['AWS_ACCESS_KEY_ID'] = 'AKIDEXAMPLE';
  process.env['AWS_SECRET_ACCESS_KEY'] = 'secret';
  service = new S3FileService({ documentsBucket: 'documents' } as AppConfig);
});

afterEach(() => {
  jest.useRealTimers();
});

async function createUploadPolicy(): Promise<{ expiration: string; conditions: unknown[] }> {
  const form = await service.createUploadForm('uploads/1', 'application/pdf', 10 * 1024 * 1024);
  return JSON.parse(Buffer.from(form.fields['Policy'] ?? '', 'base64').toString()) as {
    expiration: string;
    conditions: unknown[];
  };
}

describe('AC-4.01 HR uploads documents of up to 10 MB', () => {
  describe('given a PDF of up to 10 MB to upload as uploads/1', () => {
    it('when an upload form is made, then S3 holds it to the content type, the size and the key', async () => {
      const policy = await createUploadPolicy();

      expect(policy.conditions).toEqual(
        expect.arrayContaining([
          ['content-length-range', 1, 10 * 1024 * 1024],
          ['eq', '$Content-Type', 'application/pdf'],
          { key: 'uploads/1' },
        ]),
      );
    });

    it('when an upload form is made, then it expires after 5 minutes', async () => {
      const policy = await createUploadPolicy();

      expect(Date.parse(policy.expiration) - NOW.getTime()).toBe(300_000);
    });
  });
});

describe('AC-4.02 document links expire after 5 minutes', () => {
  describe('given a document stored as employees/e/d', () => {
    it('when a download link is made, then it expires after 5 minutes', async () => {
      const url = new URL(await service.createDownloadUrl('employees/e/d', 'hop-dong.pdf'));

      expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    });

    it('when a download link is made for a Vietnamese file name, then the file saves under that name', async () => {
      const url = new URL(await service.createDownloadUrl('employees/e/d', 'Hợp đồng NV001.pdf'));

      expect(url.searchParams.get('response-content-disposition')).toBe(
        'attachment; filename="Hop ong NV001.pdf"; filename*=UTF-8\'\'H%E1%BB%A3p%20%C4%91%E1%BB%93ng%20NV001.pdf',
      );
    });
  });
});
