---
id: adr-0020
status: accepted
date: 2026-12-17
---

# ADR 0020: write-excel-file for the monthly Excel export

## Context

HR exports the monthly timesheet to one Excel file with two sheets (BRD v5.5.7). The API only writes Excel files; it never reads one for this. The file has at most 100 employees and 31 days. The library goes into the Lambda bundle, where size adds to the cold start (NFR-02).

## Decision

- The API writes the file with the npm package `write-excel-file`, loaded with `import()` only when HR exports.
- The export runs inside the API request, because its size is bounded by the size of the company.
- The file goes to the documents bucket under `exports/` and is downloaded through a pre-signed URL. A lifecycle rule deletes it after 1 day.

## Alternatives

- **exceljs:** rejected. It reads and writes and has more features, but has had no release since 4.4.0, and brings 9 dependencies and about 22 MB.
- **CSV:** rejected. One file holds one sheet, without column widths or number formats.
- **A scheduled job or a queue for the export:** rejected. HR would wait for a file that takes a moment to build.

## Consequences

- A later need to read Excel files, such as the go-live import, chooses its own library.
- An exported file cannot be fetched again after a day; HR exports the month again, with the numbers of that moment.
