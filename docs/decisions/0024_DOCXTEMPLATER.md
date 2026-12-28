---
id: adr-0024
status: accepted
date: 2026-12-27
---

# ADR 0024: docxtemplater for contract files

## Context

HR downloads the `.docx` of a contract with its data filled in (BRD v15.5.8). The company has its own Word forms, with dots in the blanks, and Admin should not have to type tags into them. A developer already has a tool, `document-templates`, that tags a form once with the help of Claude and fills it with docxtemplater. The library goes into the Lambda bundle, where size adds to the cold start (NFR-02).

## Decision

- A developer makes a template outside the system: the tool turns the form into `<name>.template.docx` and `<name>.map.json`. The system never calls a model.
- Admin uploads the two files. The API checks that they match and fills them in with a copy of the checking and filling part of the tool, which uses the npm packages `docxtemplater`, `pizzip`, `@xmldom/xmldom` and `read-vietnamese-number`, all under the MIT license. It loads them with `import()` only when a template is uploaded, tried or filled in.
- The copied part is in `common/` and knows no document of its own: the module that uses it gives the list of fields. Only the fields of that list are allowed. A template cannot hold loops, conditions or raw XML.
- The Word file is kept in the documents bucket under `contract-templates/`, the tag map in the database. A filled file goes under `exports/`, is downloaded through a pre-signed URL and is deleted by the lifecycle rule after 1 day.
- Dates in the files read 01/07/2027, or fill three blanks with the day, the month and the year, as on Vietnamese contracts. ADR 0016 stays the format of the screens.

## Alternatives

- **Placeholders typed by Admin, such as `{employee_name}`:** rejected. Typing them exactly is work for a developer, not for Admin.
- **The whole tool in the API, with Claude on Amazon Bedrock:** rejected. The forms rarely change, so it would add a cost and a service for a few runs a year.
- **easy-template-x:** rejected. It fills templates too, but is used far less: about 57,000 downloads a week against 1.9 million.
- **docx-templates:** rejected. It runs JavaScript written inside the template, which an uploaded file must not do.
- **Filling the template in the browser:** rejected. The template and the national ID and salary rules would then be in two places.

## Consequences

- A changed form needs a developer to make the two files again.
- The list of fields is in the tool and in the module that fills the template: a new field has to be added to both.
- The Lambda bundle grows by about 0.4 MB, from 8.3 to 8.7 MB.
- Values are plain text: a table with one row per allowance is not possible.
