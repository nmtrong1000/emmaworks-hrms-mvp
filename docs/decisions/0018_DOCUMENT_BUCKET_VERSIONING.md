---
id: adr-0018
status: accepted
date: 2026-12-09
---

# ADR 0018: Versioning on the documents bucket, with deleted files kept 30 days

## Context

Employee documents (contracts, ID copies) are in the File Storage bucket (HLD C2, NFR-12). HR deletes a document from the app, and the daily clean-up job deletes the documents of employees whose retention has ended (BRD v1.5.6, NFR-20). Without versioning, an S3 delete is final: a document HR deletes by mistake, or a bug in the clean-up job, loses the file for good, and these files often exist nowhere else. The retention rule still requires deleted personal data to be gone.

## Decision

- The documents bucket has versioning on. A delete leaves the file as an older version behind a delete marker.
- A lifecycle rule deletes older versions 30 days after they stop being current, and removes delete markers once nothing is behind them. A deleted document can be restored for 30 days, then is gone for good.
- Files under `uploads/` (sent by the browser, not yet checked by the API) expire after 1 day, older versions included: they were never on a profile, so there is nothing to restore.
- The API deletes a document's file before its row: if S3 fails, the document stays and HR tries again. So a profile has files only while it has rows, and deleting a profile or running the clean-up job calls S3 only for profiles with rows.
- Restoring is done by an operator with the AWS CLI, by deleting the delete marker. The document's row is not restored, so HR uploads the restored file again.

## Alternatives

- **No versioning:** rejected by the user. A deleted file cannot be recovered, which is too risky for documents that often exist nowhere else.
- **Versioning without a lifecycle rule:** rejected. Deleted personal data would stay forever, against BRD v1.5.6 and NFR-20, and storage would keep growing.
- **A soft delete in the database, deleting the file later:** rejected. It needs a new column, a filter in every document query and another clean-up, and does not protect against a bug that deletes files directly.
- **AWS Backup for S3:** rejected. It costs more and adds a backup vault and plan to run, for a bucket under 10 GB (NFR-01).

## Consequences

- Deleted documents take up storage for 30 more days, a small amount at under 10 GB in total.
- Data the clean-up job deletes after 5 years is gone for good 30 days later.
- Moving an upload from `uploads/` to the employee's folder leaves an older version in `uploads/` for 1 day.
- Restoring a file is a manual operator step; the app has no "restore" action.
