---
phase: 15
status: in-progress
---

# Phase 15: Contract files

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today HR types every contract and appendix by hand in Word. This phase lets HR make the file from a Word template that the system fills with the company, employee and contract data.

## In Scope

- Company details in the company settings, set by Admin
- Word template per contract type, and one for appendices
- Upload, replacement and trial of templates by Admin
- Contract and appendix files made from a template
- Download of the files as `.docx`

## Out of Scope

- Making a template from the company's Word form; a developer does it outside the system
- Sample templates written by us
- Contract records, appendices and signed copies, except when an appendix can be added (AC-15.12)
- PDF files
- Electronic signatures

## Tasks

### Database

- [x] **T-15.01**: Store the details of the company: name, tax code, address, legal representative and their title. There is one set of them for the whole system.
  - Rule: BRD v15.4.6 · Depends on: —
- [x] **T-15.02**: Store the template in use for each of the three contract types and for appendices: its Word file and its tag map. A new upload takes the place of the old one.
  - Rule: BRD v15.5.8 · Depends on: —
- [x] **T-15.03**: Remove the temporary workplace stored with each contract. The company address is the workplace of every contract.
  - Rule: BRD v15.5.8 · Depends on: T-15.01

### API

- [x] **T-15.04**: Let Admin save the company details, and HR and Managers read them. All five are required, and the audit log records each change.
  - Rule: BRD v15.4.6, v15.4.7, NFR-18 · Depends on: T-15.01
- [x] **T-15.05**: Let Admin upload, replace, download and try the template of each contract type and of appendices, as two files: `<name>.template.docx` and `<name>.map.json`. Two files that do not match and unknown fields are refused, and the audit log records each change.
  - Rule: BRD v15.5.8, v15.4.7, NFR-12, NFR-18 · Depends on: T-15.02
- [x] **T-15.06**: Make the `.docx` of a contract from the template of its type, with the company, employee and contract data; without data, the dots of the form stay. It is refused without that template or once signed.
  - Rule: BRD v15.4.4, v15.5.8 · Depends on: T-15.03, T-15.04, T-15.05
- [x] **T-15.07**: Make the `.docx` of an appendix from the appendix template, with only the terms it changes and the number of its contract. It is refused without that template or once signed.
  - Rule: BRD v15.4.4, v15.5.8 · Depends on: T-15.06

- [x] **T-15.12**: Refuse a new appendix while the contract has no signed copy, or while it has an appendix without one.
  - Rule: BRD v15.5.8 · Depends on: —

### Web

- [x] **T-15.08**: Build the "Thông tin công ty" page for Admin with the five details. HR and Managers view it under "Quy định công ty", without a save button.
  - Rule: BRD v15.4.6, v15.4.7 · Depends on: T-15.04
- [x] **T-15.09**: Build the "Mẫu hợp đồng" page for Admin with the four templates. Admin uploads, replaces, downloads and tries each template there.
  - Rule: BRD v15.5.8 · Depends on: T-15.05
- [x] **T-15.10**: Add "Tải hợp đồng (.docx)" and "Tải phụ lục (.docx)" to the page of a contract, for the contract and for each appendix, while it has no signed copy. HR gets the filled file, or a message that the template is missing.
  - Rule: BRD v15.4.4, v15.5.8 · Depends on: T-15.06, T-15.07

- [x] **T-15.13**: Hide the appendices of an unsigned contract and "Thêm phụ lục" while an appendix is unsigned. HR then changes the terms in one place only.
  - Rule: BRD v15.5.8 · Depends on: T-15.12

### Infra

None.

### Docs

- [x] **T-15.11**: Correct the BRD on the workplace of a contract and on who manages templates, and add company details and templates to the HLD. A reader then finds the rules the system follows.
  - Rule: BRD v15.4.4, v15.5.8 · Depends on: T-15.01 to T-15.10

## Acceptance criteria

### AC-15.01

- **Definition**: Admin can enter and change the company details; HR and Managers only view them.
- **Rule**: BRD v15.4.6, v15.4.7
- **Example**:
  - Given no details are saved, when Admin enters all five under "Thông tin công ty" and saves, then HR user Lan sees the same values under "Quy định công ty", without a save button.
  - Given the page is open, when Admin clears the tax code and saves, then the field shows "Vui lòng nhập thông tin này." and nothing is saved.

### AC-15.02

- **Definition**: Only Admin can upload one Word template per contract type and one for appendices, and replace each at any time.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given no template exists, when Admin uploads `thu-viec.docx` and its `thu-viec.map.json` for "Thử việc" under "Mẫu hợp đồng", then that row shows the file name and the other three show that they have none.
  - Given the same, when Admin uploads `thu-viec-2.docx` and its tag map there, then the row shows only `thu-viec-2.docx`, and the next probation file is made from it.
  - Given the page is open, when Admin picks a PDF as the Word file, then it is refused and the template in use stays.
  - Given HR user Lan is logged in, when she looks at the menu, then "Mẫu hợp đồng" is not there.

### AC-15.03

- **Definition**: A template is refused when its two files do not match or when it has a field the system has no data for, and the one in use stays.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given the Word file of the probation template and the tag map of the appendix template, when Admin uploads them together, then they are refused as not matching.
  - Given a template with `employee.hometown`, which the system does not have, when Admin uploads it, then that name is shown and nothing is saved.
  - Given the two right files, when Admin uploads them, then the template is saved.

### AC-15.04

- **Definition**: HR can download a contract as a Word file filled in with the company, employee and contract data.
- **Rule**: BRD v15.4.4, v15.5.8
- **Example**:
  - Given An's probation contract with salary 12,000,000 and "Ăn trưa" 730,000, when Lan clicks "Tải hợp đồng (.docx)", then the `.docx` shows the company details, An's name, the contract number, its dates, both amounts and the salary in words, "Mười hai triệu đồng".
  - Given the same, when she opens it in Word, then no tag is left and she can edit the text.

### AC-15.05

- **Definition**: HR can download an appendix as a Word file with only the terms it changes, their date and the number of its contract.
- **Rule**: BRD v15.4.4, v15.5.8
- **Example**:
  - Given An's contract `001/2027/HĐLĐ` has an appendix with salary 17,000,000 from 2027-07-01, when Lan clicks "Tải phụ lục (.docx)" on it, then the file shows `001/2027/HĐLĐ`, 17,000,000 and "ngày 01 tháng 07 năm 2027".
  - Given that appendix keeps the job title and the allowances, when she reads the file, then it shows neither.

### AC-15.06

- **Definition**: Without the template it needs, a contract or appendix file is refused with the reason.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given there is no template for "Xác định thời hạn", when Lan asks for the file of such a contract, then she sees which template is missing and nothing downloads.
  - Given Admin uploads that template, when Lan tries again, then the file downloads.

### AC-15.07

- **Definition**: The workplace in a contract file is the company address.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given the company address is "12 Lý Thường Kiệt, Hà Nội", when Lan downloads a contract file, then its workplace is that address.

### AC-15.08

- **Definition**: The audit log records every change to the company details and the templates.
- **Rule**: BRD v15.4.6, NFR-18
- **Example**:
  - Given Admin changed the company address, when Admin opens "Nhật ký", then the entry shows the old and the new address.
  - Given Admin replaced the probation template, when Admin opens "Nhật ký", then the entry shows who did it, the contract type and both file names.

### AC-15.09

- **Definition**: Where data is missing from a profile or the company details, the file keeps the dots of the company's form.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given Bình's profile has no national ID number, when Lan downloads his contract file, then the dots of the form stay in its place and the rest is filled in.

### AC-15.10

- **Definition**: The Word file of a contract or appendix can be downloaded only while it has no signed copy.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given An's contract has no signed copy, when Lan opens it, then "Tải hợp đồng (.docx)" is there.
  - Given Lan uploaded the signed copy, when she opens it again, then "Tải hợp đồng (.docx)" is gone and the signed copy still downloads.

### AC-15.11

- **Definition**: Admin can download a trial file of a template, filled with made-up data.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given a saved template, when Admin clicks "Xem thử", then a `.docx` downloads with a made-up employee and contract filled in.

### AC-15.12

- **Definition**: HR can add an appendix only to a signed contract, and only when no other appendix of it is unsigned.
- **Rule**: BRD v15.5.8
- **Example**:
  - Given An's contract has no signed copy, when Lan opens it, then she edits its terms there and sees no appendices.
  - Given the contract is signed and has an unsigned appendix, when Lan opens it, then "Thêm phụ lục" is not there; once she uploads the signed copy of that appendix, it is.

## Decisions

- Only a signed contract gets an appendix, and one appendix at a time is unsigned. Reason: before signing, the contract itself is edited, so an appendix would be a second place for the same terms. Changed on 2026-12-28.
- Deleting a wrong signed copy leaves the appendices of the contract as they are.
- A probation keeps the job group HR picked, shown as "Thời gian thử việc tối đa". Reason: it was only checked and then lost, so HR saw an empty field after saving. Changed on 2026-12-28.
- Admin, not HR, manages the templates; HR only downloads the filled files.
- A template is made once from the company's Word form, outside the system: a developer runs the `document-templates` module with Claude on their own machine and gets `<name>.template.docx` and `<name>.map.json`. Admin only uploads the two files. Changed on 2026-12-27; before, Admin typed placeholders into Word.
- A changed form needs a developer to make the two files again. Reason: Admin should not type tags.
- The API takes over only the part of the module that checks and fills a template.
- Admin checks a template with a trial file of made-up data. Reason: Admin does not see contracts.
- The workplace of every contract is the company address; contracts and appendices hold none of their own. Reason: everyone works at the same place.
- A contract or appendix file is made at each download and not stored. Reason: a stored file would be out of date after an edit.
- Missing data leaves the dots of the form instead of stopping the download. Reason: HR can fill it in Word or by hand.
- An appendix file holds only the terms it changes.
- A signed contract or appendix has no Word file to download, only its signed copy. Reason: a new file could differ from the signed paper.
- Amounts are available in numbers and in words.
- A date with three blanks in the form, "ngày …… tháng …… năm ……", is three fields: day, month and year. A date with one blank reads 01/07/2027. The screens keep 2027-07-01.
- The fields come from a fixed list, such as `employee.full_name`. Reason: a new one would need a place to enter its value for each employee.
- Contract management is split into two phases: contract management and contract files. Reason: together they pass the limit of 15 acceptance criteria.
- A library fills the `.docx` templates, which are kept in S3, at no noticeable cost; the library needs an ADR at DESIGN.

## Verification

Staging, 2026-12-28.

| AC | Status | Result |
| --- | :---: | --- |
| AC-15.01 | ✅ | HR saw the new address without a save button; an empty tax code was refused. |
| AC-15.02 | ✅ | A new template took the place of the old one; a PDF was refused; the download is one zip; HR has no "Mẫu hợp đồng" in the menu. |
| AC-15.03 | ❌ | All wrong pairs were refused and the right one was saved. But the probation Word file with the tag map of appendices was refused for unknown fields, not as not matching. Fixed on 2026-12-28 with an API test; to check again on staging after the next deploy. |
| AC-15.04 | ✅ | The probation file has the contract, employee and company data, 12.000.000 and "Mười hai triệu đồng", "Ăn trưa: 730.000", and no tag left. |
| AC-15.05 | ✅ | The appendix file has only the new salary, "ngày 01 tháng 07 năm 2027" and the contract number. |
| AC-15.06 | ✅ | Refused for a definite term and for an appendix without a template; both downloaded after the upload. |
| AC-15.07 | ✅ | The workplace is the company address. |
| AC-15.08 | ✅ | "Nhật ký" shows the old and new address, the contract type and both file names. |
| AC-15.09 | ✅ | No national ID, date of birth or bank account: the dots stay. |
| AC-15.10 | ✅ | After signing, the Word button is gone and the signed copy downloads unchanged. |
| AC-15.11 | ✅ | The trial file has a made-up employee and contract. |
| AC-15.12 | ✅ | No appendices before signing; one unsigned appendix at a time. |
