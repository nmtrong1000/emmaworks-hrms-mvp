import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DocumentsStore } from './documents-store';

const API = 'http://localhost:3000';

function envelope(data: unknown): object {
  return { data, meta: { requestId: 'r' } };
}

function setUp(): { store: DocumentsStore; http: HttpTestingController } {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return { store: TestBed.inject(DocumentsStore), http: TestBed.inject(HttpTestingController) };
}

describe('DocumentsStore', () => {
  it('AC-4.01 uploads in three steps: form, file to S3, document on the profile', async () => {
    const { store, http } = setUp();
    const file = new File(['%PDF'], 'hop-dong.pdf', { type: 'application/pdf' });
    const result = firstValueFrom(store.upload('e1', 'LABOUR_CONTRACT', file, 'application/pdf'));

    const form = http.expectOne(`${API}/employees/e1/document-uploads`);
    expect(form.request.body).toEqual({ fileName: 'hop-dong.pdf', contentType: 'application/pdf' });
    form.flush(
      envelope({
        uploadKey: 'uploads/1',
        url: 'https://documents.s3.test/',
        fields: { key: 'uploads/1' },
        expiresAt: '2027-03-01T02:05:00.000Z',
      }),
    );
    http.expectOne('https://documents.s3.test/').flush('', { status: 204, statusText: 'OK' });
    const added = http.expectOne(`${API}/employees/e1/documents`);
    expect(added.request.body).toEqual({
      uploadKey: 'uploads/1',
      type: 'LABOUR_CONTRACT',
      fileName: 'hop-dong.pdf',
    });
    added.flush(envelope({ id: 'd1' }), { status: 201, statusText: 'Created' });

    await expect(result).resolves.toEqual({ id: 'd1' });
  });

  it('AC-4.01 adds nothing to the profile when S3 refuses the file', async () => {
    const { store, http } = setUp();
    const result = firstValueFrom(
      store.upload('e1', 'OTHER', new File(['x'], 'a.pdf'), 'application/pdf'),
    );

    http
      .expectOne(`${API}/employees/e1/document-uploads`)
      .flush(envelope({ uploadKey: 'uploads/1', url: 'https://documents.s3.test/', fields: {} }));
    http
      .expectOne('https://documents.s3.test/')
      .flush('', { status: 400, statusText: 'Bad Request' });

    await expect(result).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
    http.expectNone(`${API}/employees/e1/documents`);
  });

  it('asks for a download link through the own route for the logged-in user', async () => {
    const { store, http } = setUp();
    const result = firstValueFrom(store.download({ kind: 'own' }, 'd1'));

    http
      .expectOne(`${API}/me/documents/d1/download-url`)
      .flush(envelope({ url: 'https://documents.s3.test/d1', expiresAt: 'x' }));

    await expect(result).resolves.toBeUndefined();
  });
});
