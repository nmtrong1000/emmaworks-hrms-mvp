---
phase: 4
status: done
---

# Phase 4: Employee self-service

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today employees cannot see what HR keeps about them, and HR has no place for their documents, national ID and bank account. This phase lets employees view their own profile and documents and ask for changes, which HR approves or rejects. HR users change their own details the same way.

## In Scope

- Upload, download and deletion of documents by HR
- National ID and bank account, stored encrypted
- Masked values in the audit log
- Own profile page
- Profile change requests
- Approval by HR
- Self-approval by the only active HR user
- Emails about profile change requests
- Deletion of the documents of old employees

## Out of Scope

- Shifts
- Approval of overtime and corrections
- Approval of leave
- Go-live import of documents, national IDs and bank accounts

## Tasks

### Database

- [x] **T-4.01**: Add the national ID and the bank account to the employee profile. The two numbers are stored encrypted, and no two profiles share a national ID number.
  - Rule: BRD v1.5.6, NFR-11 · Depends on: —
- [x] **T-4.02**: Store the documents of an employee: the type, file name, size and who added it. The file itself is not in the database.
  - Rule: BRD v1.4.1 · Depends on: —
- [x] **T-4.03**: Store profile change requests with the proposed values, the status, the decision and its reason. An employee has at most one pending request.
  - Rule: BRD v1.4.1 · Depends on: —

### API

- [x] **T-4.04**: Encrypt the national ID number and the bank account number before they are saved, and decrypt them when read. The database never holds the plain numbers.
  - Rule: BRD v1.5.6, NFR-11 · Depends on: T-4.01, T-4.17
- [x] **T-4.05**: Add the national ID and the bank account to the profile. Only HR and the employee see them; the audit log keeps only the last 4 digits of each number.
  - Rule: BRD v1.4.5, v1.5.6, NFR-18 · Depends on: T-4.04
- [x] **T-4.06**: Let HR upload, list, download and delete an employee's documents. HR users cannot upload or delete their own, except the only active HR user.
  - Rule: BRD v1.4.1, v1.4.5, NFR-12, NFR-13 · Depends on: T-4.02, T-4.16
- [x] **T-4.07**: Return the logged-in user's own profile and documents. The employee can read and download them, not change them.
  - Rule: BRD v1.4.1, v1.4.5 · Depends on: T-4.05, T-4.06
- [x] **T-4.08**: Let an employee send a profile change request, list their own and cancel a pending one. A second request is refused while one is pending.
  - Rule: BRD v1.4.1 · Depends on: T-4.03, T-4.05
- [x] **T-4.09**: Let HR approve or reject profile change requests. Approval changes the profile at once; rejection needs a reason. Only the only active HR user can approve their own request.
  - Rule: BRD v1.3, v1.4.1, v1.4.5, NFR-18 · Depends on: T-4.08
- [x] **T-4.10**: Delete an employee's documents, files included, when the daily job deletes the employee 5 years after the last working day.
  - Rule: BRD v1.5.6, NFR-20 · Depends on: T-4.06
- [x] **T-4.11**: Email a new profile change request to the HR users who can approve it, and the decision to the requester. Each email is in the recipient's language.
  - Rule: BRD v1.5.5, NFR-23, ADR 0013 · Depends on: T-4.09

### Web

- [x] **T-4.12**: Add the sections "Căn cước công dân" and "Tài khoản ngân hàng" to the profile form for HR. A number in the wrong format is refused with a message at the field.
  - Rule: BRD v1.5.6 · Depends on: T-4.05
- [x] **T-4.13**: Add the "Tài liệu" section to the employee profile for HR. HR uploads a file with its type, downloads it and deletes it there.
  - Rule: BRD v1.4.1 · Depends on: T-4.06
- [x] **T-4.14**: Build the "Hồ sơ của tôi" page. The employee sees their profile and documents, sends a change request, follows their requests and cancels a pending one.
  - Rule: BRD v1.4.1, v1.4.5 · Depends on: T-4.07, T-4.08
- [x] **T-4.15**: Build the "Duyệt đơn" page for HR. Each profile change request shows the current and the proposed values, with buttons to approve and to reject with a reason.
  - Rule: BRD v1.3, v1.4.1 · Depends on: T-4.09

### Infra

- [x] **T-4.16**: Add a private, encrypted storage for documents. A file can be reached only through a link the API creates, which expires after 5 minutes.
  - Rule: BRD v1.4.1, NFR-12, NFR-13 · Depends on: —
- [x] **T-4.17**: Let the API read the encryption key from Parameter Store. The daily job gets no access, because it decrypts nothing.
  - Rule: BRD v1.5.6, NFR-11, NFR-14 · Depends on: —

### Docs

- [x] **T-4.18**: Add the creation of the encryption key to the deploy runbook. It says how to make the key and where to store it before the first deploy.
  - Rule: NFR-11, NFR-14 · Depends on: T-4.17

## Acceptance criteria

### AC-4.01

- **Definition**: HR uploads documents of an allowed type and size to a profile and deletes them; HR and the employee download them; the employee cannot upload or delete.
- **Rule**: BRD v1.4.1, v1.4.5
- **Example**:
  - Given An has a profile, when HR uploads `scan0001.pdf` (2 MB) as "Hợp đồng lao động" under "Tài liệu", then the file is listed on An's profile.
  - Given that file, when An opens "Hồ sơ của tôi", then he can download it and has no upload or delete button.
  - Given An has a profile, when HR chooses a 12 MB PDF, then HR sees "Tệp lớn hơn 10 MB."; with a `.zip` file, "Chỉ nhận tệp PDF, DOC, DOCX, JPG, PNG."
  - Given that file, when HR deletes it, then it is gone from An's profile.

### AC-4.02

- **Definition**: A document can only be reached through a link from the app, and the link stops working after 5 minutes.
- **Rule**: NFR-12, NFR-13
- **Example**:
  - Given An clicked "Tải xuống" at 09:00 and copied the link, when he opens it at 09:03, then the file downloads.
  - Given the same link, when he opens it at 09:06, then it is refused.

### AC-4.03

- **Definition**: HR enters the national ID and the bank account of an employee; they are stored encrypted; only HR and the employee see them.
- **Rule**: BRD v1.5.6, NFR-11
- **Example**:
  - Given An has no national ID, when HR saves `001099012345` on his profile, then HR sees it there and An sees it under "Hồ sơ của tôi".
  - Given it is saved, when someone reads An's row in the database, then `001099012345` is not in it.
  - Given it is saved, when Admin opens "Nhân viên", then the list shows no national ID and no bank account.

### AC-4.04

- **Definition**: A change to the national ID or bank account number is in the audit log with the old and new values masked to the last 4 digits.
- **Rule**: BRD v1.5.6, NFR-18
- **Example**:
  - Given An's bank account is `0123456789`, when HR changes it to `9876543210`, then the audit log entry in the database holds `******6789` and `******3210`, and "Nhật ký" shows Admin only that the field changed.

### AC-4.05

- **Definition**: An employee sends a change request for the fields they may change, sees it pending, and can cancel it while it is pending.
- **Rule**: BRD v1.4.1
- **Example**:
  - Given An has no pending request, when he sends "Yêu cầu thay đổi" with the phone `0912345678`, then it is "Chờ duyệt" under "Yêu cầu của tôi" and his profile keeps the old phone.
  - Given that request, when An clicks "Huỷ yêu cầu" and confirms, then it is "Đã huỷ".
  - Given An is on the form "Yêu cầu thay đổi thông tin", when he looks for his department or position, then neither can be changed there.

### AC-4.06

- **Definition**: When HR approves a change request, the profile changes at once; when HR rejects it with a reason, the profile stays the same and the employee sees the reason.
- **Rule**: BRD v1.4.1
- **Example**:
  - Given An asked for a new address, when HR clicks "Duyệt" under "Duyệt đơn", then An's profile shows the new address.
  - Given Bình asked for another national ID, when HR clicks "Từ chối" with the reason "Số CCCD sai", then his profile keeps the old one and he sees "Lý do từ chối: Số CCCD sai".

### AC-4.07

- **Definition**: An HR user's own request is approved by another active HR user, or by themselves when they are the only one, marked in the audit log.
- **Rule**: BRD v1.3, v1.4.5
- **Example**:
  - Given HR users Chi and Dũng are active and Chi sent a request, when Chi opens "Duyệt đơn", then it shows "Chờ nhân sự khác duyệt" and she has no approve button.
  - Given the same request, when Dũng approves it, then it is "Đã duyệt".
  - Given Chi is the only active HR user, when she approves her own request, then it is "Đã duyệt" and its audit log entry is marked as self-approved.

### AC-4.08

- **Definition**: The daily job also deletes the documents of an employee it deletes.
- **Rule**: BRD v1.5.6, NFR-20
- **Example**:
  - Given An's last working day was 2027-06-30 and he has 3 documents, when the job runs on 2032-07-01, then his profile, the 3 documents and their files are gone.

### AC-4.09

- **Definition**: A new change request is emailed to the HR users who can approve it, and its decision to the requester, each in the recipient's language.
- **Rule**: BRD v1.5.5, NFR-23
- **Example**:
  - Given HR users Chi (Vietnamese) and Dũng (English) are active, when An sends a request, then Chi gets an email in Vietnamese and Dũng one in English.
  - Given that request, when Dũng rejects it with a reason, then An gets an email with the reason.
  - Given Chi is the only active HR user, when she sends a request, then no email is sent.

## Decisions

- An employee may ask to change the national ID, bank account, phone, address, date of birth and gender; full name, department, position, start date, contract type, status and work email stay HR-only.
- The bank account holds the bank name, account number and account holder.
- The national ID holds the number, date of issue and place of issue.
- HR cannot upload or delete documents on their own profile; another active HR user does it; the only active HR user does it themselves. Reason: HR cannot edit their own profile either.
- An employee has at most one pending change request; a new one needs the pending one cancelled or decided.
- A change request emails the HR users who can approve it on submit, and the requester on decision, like leave. An HR user who is the only active HR user gets no email for their own request. BRD v1.5.5 is extended.
- HR uploads PDF, DOC, DOCX, JPG, JPEG and PNG files, up to 10 MB each.
- Each document has a type from a fixed list (labour contract, contract appendix, ID card copy, degree or certificate, other) and keeps its file name. Reason: scans and phone photos have names like `scan0001.pdf`; the type tells what a document is without opening it.
- Only the national ID number and the bank account number are encrypted. The date and place of issue, the bank and the account holder are stored in plain text, shown only to HR and the employee, and not masked in the audit log. Reason: BRD v1.5.6 encrypts only the two numbers.
- A national ID number is checked in three steps: exactly 12 digits; the 4th digit matches the gender and century of birth (20th century: male 0, female 1; 21st: male 2, female 3) and the 5th and 6th digits match the year of birth, when the profile has them; no other employee has the same number. The province code (digits 1 to 3) is not checked. Reason: Decree 137/2015 and Circular 59/2021 define the structure; the first 3 digits can be a country code, and provinces merged in 2025.
- The structure check runs on every save of the national ID number, the date of birth or the gender, by HR or by approving a change request. Reason: the three values never disagree.
- The API encrypts the national ID number and the bank account number with AES-256-GCM and keeps a blind index (HMAC-SHA256) of the national ID number with a unique index; both keys come from one master key in Parameter Store through HKDF. Reason: [ADR 0017](../decisions/0017_COLUMN_ENCRYPTION.md).
- The bank name is free text. Reason: a list of banks would need updating when banks rename or merge.
- A rejection needs a reason of at most 500 characters. Reason: the employee sees why.
- Documents are uploaded in three steps: the API gives a pre-signed POST that expires after 5 minutes and limits the size to 10 MB and the content type; the browser uploads to `uploads/`; the API checks the file, moves it to `employees/<employeeId>/<documentId>` and saves the document. Files left in `uploads/` are deleted by S3 after 1 day. Reason: NFR-13; S3 itself refuses a file that is too large.
- On a developer machine the API uses the staging documents bucket with the developer's AWS profile; its CORS allows only the staging web app, so documents are not uploaded locally. Reason: same as Cognito and SES; no extra tool.
- The only active HR user manages their own documents from "Hồ sơ của tôi". Reason: HR cannot open their own profile in the employee list.
- Email failures after a change request is submitted or decided are logged and do not fail the request. Reason: the request is saved; the email only tells people.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-4.01 | ✅ | HR uploads and deletes, the employee only downloads; a wrong type or size is refused. |
| AC-4.02 | ✅ | The link downloaded the file at first and was refused more than 5 minutes after it was made. |
| AC-4.03 | ✅ | HR and the employee see the numbers; the database holds them encrypted. |
| AC-4.04 | ✅ | The entry holds only the last 4 digits of the old and new numbers. |
| AC-4.05 | ✅ | The request is pending, then cancelled by the employee. |
| AC-4.06 | ✅ | Approval changes the profile at once; a rejection shows its reason. |
| AC-4.07 | ✅ | Another HR user approves; the only HR user approves their own, marked as self-approved. |
| AC-4.08 | ✅ | The documents are deleted together with the employee. |
| AC-4.09 | ✅ | HR and the requester get the emails in their own language. |
