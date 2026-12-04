---
id: adr-0013
status: accepted
date: 2026-12-04
---

# ADR 0013: An HTML and a text template per email

## Context

The Mail Service sends every email of the app through SES (ADR 0006): the invitation in phase 3, then leave notifications and reminders. An email is in the recipient's language (NFR-23), and its texts follow the translation rules (docs/conventions/I18N.md). Email clients show HTML with limited CSS: no style blocks they can rely on, no CSS variables. An email can carry an HTML part and a plain text part (`multipart/alternative`); the client shows one of them, and clients or filters that do not use HTML read the text part.

## Decision

- Each kind of email has its own template: `apps/api/src/common/mail/templates/<name>.html`, with inline styles and the colors of DESIGN.md, and `<name>.txt`, the same content as plain text.
- Both files hold `{{name}}` placeholders only, and the same ones. The texts are in `mail/i18n/<language>.json` under `email.<name>`; the values come from the Mail Service. Every value is escaped in the HTML.
- SES sends both as one email (`multipart/alternative`); the client shows one of them.
- Templates are files read from disk at run time; the build copies them next to the code and into each Lambda bundle.
- A later phase adds an email with its two template files, its keys in both languages and a call in the Mail Service.

## Alternatives

- **One HTML file, text part made from it with `html-to-text`:** rejected by the user. It adds about 190 KB to each Lambda bundle, and the text it makes is less tidy.
- **HTML only, no text part:** rejected. Clients and filters that read the text part get nothing, and spam filters score HTML-only emails worse.
- **One shared layout, each email giving only its content:** rejected by the user. Each email is laid out in its own files.
- **MJML or a template engine such as Handlebars:** rejected. A new syntax and a build step for a handful of emails.

## Consequences

- No library is added to the API for emails.
- Each email has two files to keep in step; a test checks that they use the same placeholders.
- The text part is written for reading as text.
- Each email's look is in its own file, so a change to the header or footer is made in every template.
- Tests check that every template, in both languages, leaves no placeholder unfilled and escapes values.
