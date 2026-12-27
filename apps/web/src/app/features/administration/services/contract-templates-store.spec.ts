import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ContractTemplatesStore } from './contract-templates-store';

const API = 'http://localhost:3000/contracts';
const S3 = 'https://documents.s3.test/';
const FILE = new File(['PK'], 'thu-viec.docx');
const TAG_MAP = { version: 1, tags: {} };

let store: ContractTemplatesStore;
let http: HttpTestingController;

function answer(path: string, data: unknown): unknown {
  const request = http.expectOne({ method: 'POST', url: `${API}${path}` });
  request.flush({ data, meta: { requestId: 'r' } });
  return request.request.body;
}

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  store = TestBed.inject(ContractTemplatesStore);
  http = TestBed.inject(HttpTestingController);
});

afterEach(() => {
  http.verify();
});

describe('AC-15.02 a new template takes the place of the old one', () => {
  describe('given Admin picked a file for the probation template', () => {
    it('when S3 has the file, then the API is told to use it', async () => {
      const result = firstValueFrom(store.replace('PROBATION', FILE, TAG_MAP));

      expect(answer('/template-uploads', { uploadKey: 'uploads/1', url: S3, fields: {} })).toEqual({
        fileName: 'thu-viec.docx',
      });
      http.expectOne(S3).flush('', { status: 204, statusText: 'OK' });
      expect(answer('/templates/PROBATION/replace', { kind: 'PROBATION' })).toEqual({
        uploadKey: 'uploads/1',
        fileName: 'thu-viec.docx',
        tagMap: TAG_MAP,
      });
      await expect(result).resolves.toEqual({ kind: 'PROBATION' });
    });

    it('when S3 refuses the file, then the template in use stays', async () => {
      const result = firstValueFrom(store.replace('PROBATION', FILE, TAG_MAP));
      const refused = expect(result).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
      answer('/template-uploads', { uploadKey: 'uploads/1', url: S3, fields: {} });
      http.expectOne(S3).flush('', { status: 403, statusText: 'Forbidden' });

      await refused;
      http.expectNone(`${API}/templates/PROBATION/replace`);
    });
  });
});
