import type { AppConfig } from '@api/common/config/app-config';
import { S3FileService } from './file.service';

/** Signing happens locally: no call goes to S3. */
function createService(): S3FileService {
  process.env['AWS_REGION'] = 'ap-southeast-1';
  process.env['AWS_ACCESS_KEY_ID'] = 'AKIDEXAMPLE';
  process.env['AWS_SECRET_ACCESS_KEY'] = 'secret';
  return new S3FileService({ documentsBucket: 'documents' } as AppConfig);
}

describe('S3FileService', () => {
  it('AC-4.02 gives a download link that expires after 5 minutes and downloads under the file name', async () => {
    const url = new URL(
      await createService().createDownloadUrl('employees/e/d', 'Hợp đồng NV001.pdf'),
    );

    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('response-content-disposition')).toBe(
      'attachment; filename="Hop ong NV001.pdf"; filename*=UTF-8\'\'H%E1%BB%A3p%20%C4%91%E1%BB%93ng%20NV001.pdf',
    );
  });

  it('AC-4.01 gives an upload form S3 holds to the type and size, for 5 minutes', async () => {
    const before = Date.now();
    const form = await createService().createUploadForm(
      'uploads/1',
      'application/pdf',
      10 * 1024 * 1024,
    );
    const policy = JSON.parse(Buffer.from(form.fields['Policy'] ?? '', 'base64').toString()) as {
      expiration: string;
      conditions: unknown[];
    };

    expect(policy.conditions).toEqual(
      expect.arrayContaining([
        ['content-length-range', 1, 10 * 1024 * 1024],
        ['eq', '$Content-Type', 'application/pdf'],
        { key: 'uploads/1' },
      ]),
    );
    const expiresIn = Date.parse(policy.expiration) - before;
    expect(expiresIn).toBeGreaterThan(290_000);
    expect(expiresIn).toBeLessThanOrEqual(301_000);
  });
});
