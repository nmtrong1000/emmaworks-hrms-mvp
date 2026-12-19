import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DocumentsStore } from './documents-store';

const API = 'http://localhost:3000';

function buildEnvelope(data: unknown): object {
  return { data, meta: { requestId: 'r' } };
}

let store: DocumentsStore;
let http: HttpTestingController;

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  store = TestBed.inject(DocumentsStore);
  http = TestBed.inject(HttpTestingController);
});

describe('AC-4.01 HR uploads documents to a profile', () => {
  describe('given HR is on the profile e1', () => {
    it('when HR uploads a file, then the form, the file to S3 and the document on the profile follow in turn', async () => {
      const file = new File(['%PDF'], 'hop-dong.pdf', { type: 'application/pdf' });

      const result = firstValueFrom(store.upload('e1', 'LABOUR_CONTRACT', file, 'application/pdf'));
      const form = http.expectOne(`${API}/employees/e1/document-uploads`);
      form.flush(
        buildEnvelope({
          uploadKey: 'uploads/1',
          url: 'https://documents.s3.test/',
          fields: { key: 'uploads/1' },
          expiresAt: '2027-03-01T02:05:00.000Z',
        }),
      );
      http.expectOne('https://documents.s3.test/').flush('', { status: 204, statusText: 'OK' });
      const added = http.expectOne(`${API}/employees/e1/documents`);
      added.flush(buildEnvelope({ id: 'd1' }), { status: 201, statusText: 'Created' });

      expect(form.request.body).toEqual({
        fileName: 'hop-dong.pdf',
        contentType: 'application/pdf',
      });
      expect(added.request.body).toEqual({
        uploadKey: 'uploads/1',
        type: 'LABOUR_CONTRACT',
        fileName: 'hop-dong.pdf',
      });
      await expect(result).resolves.toEqual({ id: 'd1' });
    });

    it('when S3 refuses the file, then nothing is added to the profile', async () => {
      const result = firstValueFrom(
        store.upload('e1', 'OTHER', new File(['x'], 'a.pdf'), 'application/pdf'),
      );
      http
        .expectOne(`${API}/employees/e1/document-uploads`)
        .flush(
          buildEnvelope({ uploadKey: 'uploads/1', url: 'https://documents.s3.test/', fields: {} }),
        );
      http
        .expectOne('https://documents.s3.test/')
        .flush('', { status: 400, statusText: 'Bad Request' });

      await expect(result).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
      http.expectNone(`${API}/employees/e1/documents`);
    });
  });
});

describe('DocumentsStore', () => {
  describe('given the logged-in user has the document d1', () => {
    it('when the logged-in user downloads their own document, then the link comes from the own route', async () => {
      const result = firstValueFrom(store.download({ kind: 'own' }, 'd1'));
      http
        .expectOne(`${API}/me/documents/d1/download-url`)
        .flush(buildEnvelope({ url: 'https://documents.s3.test/d1', expiresAt: 'x' }));

      await expect(result).resolves.toBeUndefined();
    });
  });
});
