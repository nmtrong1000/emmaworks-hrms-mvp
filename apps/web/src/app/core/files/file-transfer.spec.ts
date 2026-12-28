import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '@app/core/api/api-error';
import { FileTransfer } from './file-transfer';

const TARGET = {
  url: 'https://documents.s3.test/',
  fields: { key: 'uploads/1', 'Content-Type': 'application/pdf', Policy: 'p' },
};

describe('FileTransfer', () => {
  let files: FileTransfer;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    files = TestBed.inject(FileTransfer);
    http = TestBed.inject(HttpTestingController);
  });

  describe('given an S3 upload form for uploads/1', () => {
    it('when a file is uploaded, then the form fields and the file are posted to S3 without a token', async () => {
      const file = new File(['%PDF'], 'hop-dong.pdf', { type: 'application/pdf' });

      const result = firstValueFrom(files.upload(TARGET, file));
      const request = http.expectOne('https://documents.s3.test/');
      request.flush('', { status: 204, statusText: 'No Content' });

      const body = request.request.body as FormData;
      expect([...body.keys()]).toEqual(['key', 'Content-Type', 'Policy', 'file']);
      expect(body.get('file')).toBe(file);
      expect(request.request.headers.has('Authorization')).toBe(false);
      await expect(result).resolves.toBeUndefined();
    });

    it('when S3 refuses the file, then the upload fails as UPLOAD_FAILED', async () => {
      const result = firstValueFrom(files.upload(TARGET, new File(['x'], 'a.pdf')));
      http
        .expectOne('https://documents.s3.test/')
        .flush('<Error><Code>EntityTooLarge</Code></Error>', {
          status: 400,
          statusText: 'Bad Request',
        });

      await expect(result).rejects.toEqual(new ApiError('UPLOAD_FAILED', 0));
    });
  });

  describe('given a tag map to save', () => {
    it('when it is saved, then the browser downloads it as JSON under the given name', () => {
      const blobs: Blob[] = [];
      const names: string[] = [];
      URL.createObjectURL = (blob: Blob) => {
        blobs.push(blob);
        return 'blob:tag-map';
      };
      URL.revokeObjectURL = () => undefined;
      const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        names.push(this.download);
      });

      files.saveJson('probation.map.json', { version: 1 });
      click.mockRestore();

      expect(names).toEqual(['probation.map.json']);
      expect(blobs.map(({ type }) => type)).toEqual(['application/json']);
      expect(blobs[0]?.size).toBe(JSON.stringify({ version: 1 }, null, 2).length);
    });
  });
});
