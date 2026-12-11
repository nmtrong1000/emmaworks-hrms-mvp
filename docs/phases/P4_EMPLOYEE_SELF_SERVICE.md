---
phase: 4
status: done
---

# Phase 4: Employee self-service

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

Employees see their own profile and documents and ask HR to change their details; HR uploads documents and approves or rejects the changes.

## Scope

**In:** Document upload and download, encrypted national ID and bank account, masked values in the audit log, own profile page, profile change requests, approval by HR including self-approval by the only active HR user, deleting the documents of resigned employees after 5 years.

**Out:** Shifts (phase 5), approval of overtime and corrections (phase 6), approval of leave (phase 7), go-live import of documents, national IDs and bank accounts (phase 11).

## Tasks

- [x] **T-4.01** `infra` Add the private, encrypted documents bucket and let the API create upload and download links for it
  - Rule: BRD v1.4.1, NFR-12, NFR-13 · Depends on: —
- [x] **T-4.02** `infra` Let the API and the jobs read the column encryption key from Parameter Store
  - Rule: BRD v1.5.6, NFR-11, NFR-14 · Depends on: —
- [x] **T-4.03** `docs` Add creating the column encryption key to the deploy runbook
  - Rule: NFR-11, NFR-14 · Depends on: T-4.02
- [x] **T-4.04** `api` Add column encryption for national ID and bank account
  - Rule: BRD v1.5.6, NFR-11 · Depends on: T-4.02
- [x] **T-4.05** `api` Add the national ID (number, date and place of issue) and the bank account (bank, number, holder) to the employee profile, shown only to HR and the employee, masked in the audit log
  - Rule: BRD v1.4.5, BRD v1.5.6, NFR-18 · Depends on: T-4.04
- [x] **T-4.06** `api` Add the File Service and the document routes: upload, list, download, delete; HR manages their own documents only when they are the only active HR user
  - Rule: BRD v1.4.1, BRD v1.4.5, NFR-12, NFR-13 · Depends on: T-4.01
- [x] **T-4.07** `api` Add the own profile route: the employee reads their profile and documents
  - Rule: BRD v1.4.1, BRD v1.4.5 · Depends on: T-4.05, T-4.06
- [x] **T-4.08** `api` Add profile change requests: submit, list own, cancel a pending one
  - Rule: BRD v1.4.1 · Depends on: T-4.05
- [x] **T-4.09** `api` Add approval of profile change requests: list, approve and apply at once, reject with a reason, self-approval by the only active HR user
  - Rule: BRD v1.3, BRD v1.4.1, BRD v1.4.5, NFR-18 · Depends on: T-4.08
- [x] **T-4.10** `api` Delete the documents of resigned employees in the clean-up job
  - Rule: BRD v1.5.6, NFR-20 · Depends on: T-4.06
- [x] **T-4.11** `web` Add national ID and bank account to the employee profile form for HR
  - Rule: BRD v1.5.6 · Depends on: T-4.05
- [x] **T-4.12** `web` Add the documents section to the employee profile for HR: upload, download, delete
  - Rule: BRD v1.4.1 · Depends on: T-4.06
- [x] **T-4.13** `web` Build the "Hồ sơ của tôi" page: own profile, documents, change request form, own requests
  - Rule: BRD v1.4.1, BRD v1.4.5 · Depends on: T-4.07, T-4.08
- [x] **T-4.14** `web` Build the "Duyệt đơn" page for HR with profile change requests
  - Rule: BRD v1.3, BRD v1.4.1 · Depends on: T-4.09
- [x] **T-4.15** `api` Email the HR users who can approve a profile change request when it is submitted, and the requester when it is decided
  - Rule: BRD v1.5.5, NFR-23, ADR 0013 · Depends on: T-4.09

## Acceptance criteria

| ID | Rule | Criterion | Example |
| --- | --- | --- | --- |
| AC-4.01 | BRD v1.4.1, BRD v1.4.5 | HR uploads documents of an allowed type and size to an employee profile with a document type, and deletes them; HR and the employee download them; the employee cannot upload, change or delete them. | HR uploads `scan0001.pdf` (2 MB) as Labour contract to An's profile; An downloads it from "Hồ sơ của tôi" and sees no upload or delete button. A 12 MB PDF or a `.zip` file is refused. |
| AC-4.02 | NFR-12, NFR-13 | A document can only be reached through a link from the app, and the link stops working after 5 minutes. | An gets a download link at 09:00; at 09:06 the same link is refused. |
| AC-4.03 | BRD v1.5.6, NFR-11 | HR enters the national ID and bank account of an employee; they are stored encrypted; only HR and the employee see them. | HR saves An's national ID `001099012345`; the database holds no `001099012345`; An sees it on their profile; Admin's employee list does not show it. |
| AC-4.04 | BRD v1.5.6, NFR-18 | A change to the national ID or bank account is in the audit log with old and new values masked to the last 4 digits. | HR changes An's bank account from `0123456789` to `9876543210`; the entry holds `******6789` and `******3210`. |
| AC-4.05 | BRD v1.4.1 | The employee submits a change request with new values for the fields they may change, sees it pending, and can cancel it while it is pending. | An asks to change the phone to `0912345678` on 2027-03-10; the request is pending; An cancels it; it shows as cancelled. |
| AC-4.06 | BRD v1.4.1 | HR approves a change request and the new values apply to the profile at once; HR rejects one with a reason, the profile stays the same and the employee sees the reason. | HR approves An's new address; An's profile shows it at once. HR rejects Bình's national ID change with "Số CCCD sai"; Bình sees the reason. |
| AC-4.07 | BRD v1.3, BRD v1.4.5 | An HR user's own change request is approved by another active HR user; when they are the only active HR user, they approve it themselves and the audit log marks it as self-approved. | With HR Chi and HR Dũng active, Chi cannot approve her own request and Dũng can. With Chi the only active HR user, Chi approves her own request and the entry says self-approved. |
| AC-4.08 | BRD v1.5.6, NFR-20 | The daily clean-up job also deletes the documents of an employee it deletes. | On 2032-07-01 the job deletes An (last working day 2027-06-30) and An's 3 documents. |
| AC-4.09 | BRD v1.5.5, NFR-23 | When a change request is submitted, the HR users who can approve it get an email; when it is approved or rejected, the requester gets an email; each email is in the recipient's language. | An submits a request; HR Chi (Vietnamese) and HR Dũng (English) each get an email in their language. Dũng rejects it; An gets an email with the reason. |

## Open questions

None.

## Decisions

- An employee may ask to change the national ID, bank account, phone, address, date of birth and gender; full name, department, position, start date, contract type, status and work email stay HR-only. Reason: the user's choice. (Open question 1)
- The bank account holds the bank name, account number and account holder. Reason: the user's choice. (Open question 2)
- The national ID holds the number, date of issue and place of issue. Reason: the user's choice. (Open question 3)
- HR cannot upload or delete documents on their own profile; another active HR user does it; the only active HR user does it themselves. Reason: the user's choice; same as phase 3, where HR cannot edit their own profile. (Open question 6)
- An employee has at most one pending change request; a new one needs the pending one cancelled or decided. Reason: the user's choice. (Open question 7)
- A change request emails the HR users who can approve it on submit, and the requester on decision, like leave. An HR user who is the only active HR user gets no email for their own request. Reason: the user's choice; BRD v1.5.5 is extended. (Open question 8)
- HR uploads PDF, DOC, DOCX, JPG, JPEG and PNG files, up to 10 MB each. Reason: the user's choice. (Open question 4)
- Each document has a type from a fixed list (labour contract, contract appendix, ID card copy, degree or certificate, other) and keeps its file name. Reason: scans and phone photos have names like `scan0001.pdf`; the type tells what a document is without opening it. (Open question 5)
- Only the national ID number and the bank account number are encrypted. The date and place of issue, the bank and the account holder are stored in plain text, shown only to HR and the employee, and not masked in the audit log. Reason: BRD v1.5.6 encrypts only the two numbers. (Open question 9)
- A national ID number is checked in three steps: exactly 12 digits; the 4th digit matches the gender and century of birth (20th century: male 0, female 1; 21st: male 2, female 3) and the 5th and 6th digits match the year of birth, when the profile has them; no other employee has the same number. The province code (digits 1 to 3) is not checked. Reason: Decree 137/2015 and Circular 59/2021 define the structure; the first 3 digits can be a country code, and provinces merged in 2025. (DESIGN)
- The structure check runs on every save of the national ID number, the date of birth or the gender, by HR or by approving a change request. Reason: the three values never disagree. (DESIGN)
- The API encrypts the national ID number and the bank account number with AES-256-GCM and keeps a blind index (HMAC-SHA256) of the national ID number with a unique index; both keys come from one master key in Parameter Store through HKDF. Reason: [ADR 0017](../decisions/0017_COLUMN_ENCRYPTION.md). (DESIGN)
- The bank name is free text. Reason: a list of banks would need updating when banks rename or merge. (DESIGN)
- A rejection needs a reason of at most 500 characters. Reason: the employee sees why. (DESIGN)
- Documents are uploaded in three steps: the API gives a pre-signed POST that expires after 5 minutes and limits the size to 10 MB and the content type; the browser uploads to `uploads/`; the API checks the file, moves it to `employees/<employeeId>/<documentId>` and saves the document. Files left in `uploads/` are deleted by S3 after 1 day. Reason: NFR-13; S3 itself refuses a file that is too large. (DESIGN)
- On a developer machine the API uses the staging documents bucket with the developer's AWS profile; its CORS allows only the staging web app, so documents are not uploaded locally (user decision). Reason: same as Cognito and SES; no extra tool. (DESIGN)
- The only active HR user manages their own documents from "Hồ sơ của tôi". Reason: HR cannot open their own profile in the employee list (phase 3). (DESIGN)
- Email failures after a change request is submitted or decided are logged and do not fail the request. Reason: the request is saved; the email only tells people. (DESIGN)

## Deviations

- T-4.02 lets only the API read the column encryption key, not the jobs: the clean-up job deletes rows and files and decrypts nothing. Decided at DESIGN.
- The first staging check failed: saving any change to an employee profile answered `400` with `whitelistValidation` on every field. Cause: `@nestjs/mapped-types` loads `class-validator` through `createRequire`, which esbuild left out of the Lambda bundle, so `UpdateEmployeeDto` (a `PartialType`) had no validation rules on Lambda. Local runs and the API tests use the unbundled code and did not show it. Fixed in #11 with an esbuild plugin in `apps/api/scripts/bundle-lambda.mjs`.
- After the phase was merged, the web stylesheets were reorganised to one `.scss` per component, shared styles in `src/_page.scss` and no CSS in `.ts` files, and form fields keep one line for their message on every screen width (#12, user request).

## Verification

Staging, 2026-12-10, `main` at `72b9a5e` (#11, #12 and #13 included): https://hrms-staging.emmaworks.store, API https://api.hrms-staging.emmaworks.store.

| Check | Result |
| --- | --- |
| E1 `GET /health` | Pass: database `UP` |
| CORS preflight `OPTIONS /employees/me/documents` from the web origin | Pass: `204`; `GET /employees/me` without a token still `401` |
| HR edits an employee profile and saves it | Pass after #11: checked by hand by the user |
| Documents bucket configuration, read in the AWS console by the user | Pass: versioning on; `DeleteUnconfirmedUploads` on prefix `uploads/` expires current versions after 1 day and older versions after 1 day; `DeleteOldVersions` on the whole bucket deletes older versions after 30 days and removes expired delete markers |
| AC-4.01 HR uploads a document to an employee profile | Pass: checked by hand by the user |
| AC-4.02 the download link stops working after 5 minutes | Pass: the download link answered `200` with `x-amz-server-side-encryption: AES256` and the original file name; the same link opened more than 5 minutes after it was signed was refused |
| AC-4.07 self-approval by the only active HR user | Pass after #13: the only HR user approved their own request; the audit log entry shows the self-approved label |
| AC-4.03, AC-4.04, AC-4.05, AC-4.06, AC-4.08, AC-4.09 | Pass: checked by the user; also covered by the API tests (189) and the end-to-end tests against a faked API (62) |

Findings:

- The audit log showed raw translation keys for the self-approved, document and sensitive fields, and the date picker named the months in Vietnamese in English mode. Fixed in #13.
- Some audit log values still show raw codes, such as `LABOUR_CONTRACT` and `PENDING → APPROVED`. No follow-up unless the user asks for one.
