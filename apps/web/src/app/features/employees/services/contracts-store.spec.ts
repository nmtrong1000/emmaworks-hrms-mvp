import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import type { ContractForm } from '@app/features/employees/models/contract';
import { ContractsStore } from './contracts-store';

const API = 'http://localhost:3000';
const S3 = 'https://documents.s3.test/';
const FORM: ContractForm = {
  number: '001/2026/HĐLĐ',
  type: 'DEFINITE_TERM',
  startDate: '2026-06-01',
  endDate: '2028-05-31',
  probationJobGroup: null,
  legalException: null,
  jobTitle: 'Kế toán',
  salary: '12000000',
  allowances: [],
};
const HISTORY = { officialStartDate: '2023-06-01', priorDefiniteTerms: 1 };
const SIGNED_COPY = { file: new File(['%PDF'], 'hd.pdf'), contentType: 'application/pdf' } as const;

let store: ContractsStore;
let http: HttpTestingController;

function answer(method: string, path: string, data: unknown): unknown {
  const request = http.expectOne({ method, url: `${API}${path}` });
  request.flush({ data, meta: { requestId: 'r' } });
  return request.request.body;
}

function acceptUpload(): void {
  answer('POST', '/contracts/signed-copy-uploads', { uploadKey: 'uploads/1', url: S3, fields: {} });
  http.expectOne(S3).flush('', { status: 204, statusText: 'OK' });
}

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  store = TestBed.inject(ContractsStore);
  http = TestBed.inject(HttpTestingController);
});

afterEach(() => {
  http.verify();
});

describe('AC-14.10 the first contract of an existing employee', () => {
  describe('given HR filled in the contract and what came before it', () => {
    it('when HR saves, then the history is saved before the contract', async () => {
      const result = firstValueFrom(store.create('e1', FORM, HISTORY));

      expect(answer('PATCH', '/employees/e1', {})).toEqual(HISTORY);
      expect(answer('POST', '/contracts', { id: 'c1' })).toEqual({ ...FORM, employeeId: 'e1' });
      await expect(result).resolves.toEqual({ id: 'c1' });
    });

    it('when the history is refused, then no contract is sent', async () => {
      const result = firstValueFrom(store.create('e1', FORM, HISTORY));
      http
        .expectOne(`${API}/employees/e1`)
        .flush(
          { error: { code: 'EMPLOYEES_OFFICIAL_START_BEFORE_START', message: 'x', details: [] } },
          { status: 422, statusText: 'Unprocessable Entity' },
        );

      await expect(result).rejects.toMatchObject({
        code: 'EMPLOYEES_OFFICIAL_START_BEFORE_START',
      });
    });
  });
});

describe('AC-14.06 HR uploads the signed copy', () => {
  describe('given HR picked a PDF', () => {
    it.each([
      [null, '/contracts/c1/attach-signed-copy'],
      ['a1', '/contracts/c1/appendices/a1/attach-signed-copy'],
    ])('when it is for appendix %s, then it is kept at %s', async (appendixId, path) => {
      const result = firstValueFrom(
        store.attachSignedCopy({ contractId: 'c1', appendixId }, SIGNED_COPY),
      );
      acceptUpload();

      expect(answer('POST', path, { id: 'c1' })).toEqual({
        uploadKey: 'uploads/1',
        fileName: 'hd.pdf',
      });
      await expect(result).resolves.toEqual({ id: 'c1' });
    });
  });
});

describe('AC-14.13 HR asks to change their own contracts', () => {
  describe('given HR filled in a first contract with a signed copy', () => {
    it('when they send it, then one request has the history, the contract and the signed copy', async () => {
      const result = firstValueFrom(
        store.requestChange({ action: 'ADD_CONTRACT', contract: FORM }, SIGNED_COPY, HISTORY),
      );
      acceptUpload();

      expect(answer('POST', '/me/profile-change-requests', { request: { id: 'r1' } })).toEqual({
        ...HISTORY,
        contractChange: {
          action: 'ADD_CONTRACT',
          contract: FORM,
          signedCopy: { uploadKey: 'uploads/1', fileName: 'hd.pdf' },
        },
      });
      await expect(result).resolves.toEqual({ request: { id: 'r1' } });
    });
  });
});
