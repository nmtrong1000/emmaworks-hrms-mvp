# Non-functional Requirements

Area follows the quality characteristics of ISO/IEC 25010. Sources: `README.md` (README), `docs/BRD.md` (BRD), `docs/HLD.html` (HLD). New: not in the sources yet.

| ID | Area | Requirement | Target | Applies to | Source |
|---|---|---|---|---|---|
| NFR-01 | Performance efficiency | The system handles the load of one company | ≤ 100 employees, ~110,000 API requests / month, < 10 GB of documents, < 2,000 emails / month | Both | BRD v1.2, README 2 |
| NFR-02 | Performance efficiency | The first request after a quiet period answers in acceptable time | ≤ 2 s | API | HLD |
| NFR-03 | Performance efficiency | Other API requests answer quickly | p95 ≤ 500 ms | API | New |
| NFR-04 | Performance efficiency | The web app loads quickly on a phone | First load ≤ 3 s on 4G | Web | New |
| NFR-05 | Reliability | The production database stays available when nobody uses it | No pause after inactivity | API | README 2 |
| NFR-06 | Reliability | Data loss after a database failure is limited | RPO ≤ 24 h | API | README 2 |
| NFR-07 | Reliability | Service is restored quickly after a database failure | RTO ≤ 1 working day | API | New |
| NFR-08 | Security | Only logged-in users reach the API | Every API route requires a valid token, except `GET /health` | API | HLD |
| NFR-09 | Security | A role change or deactivation applies quickly | Effective within 1 hour | API | BRD v1.3 |
| NFR-10 | Security | All traffic is encrypted in transit | HTTPS for browser and API; TLS to the database | Both | HLD |
| NFR-11 | Security | National ID numbers, bank accounts, salaries, allowances and insurance salaries are encrypted at rest | Column-level encryption | API | BRD v1.5.6 |
| NFR-12 | Security | Uploaded documents are protected at rest | Private, encrypted storage | API | New |
| NFR-13 | Security | Download and upload links are short-lived | Pre-signed URLs expire after 5 minutes | API | New |
| NFR-14 | Security | Secrets are never in the code | No secret in code or committed files | API | HLD |
| NFR-15 | Security | Passwords are hard to guess | ≥ 8 characters with upper case, lower case and a number | Both | New |
| NFR-16 | Security | Idle sessions end | Signed out after 30 minutes without activity | Web | New |
| NFR-17 | Security | A flood of requests is limited | 50 requests / s steady, 100 burst | API | New |
| NFR-18 | Security | Every change to HR data can be traced | Who, what and when are recorded for each change | API | BRD v1.4.4, v1.5.2 |
| NFR-19 | Security | Audit log entries are kept for a fixed period | 2 years | API | BRD v1.5.6 |
| NFR-20 | Security | Resigned employees' data is not kept longer than needed | Deleted 5 years after the last working day | API | BRD v1.5.6 |
| NFR-21 | Security | Logs do not keep data forever | Log retention 30 days | API | New |
| NFR-28 | Security | A login does not last forever | Access and ID tokens valid 1 hour; refresh token valid 30 days, then the user logs in again | Both | New |
| NFR-22 | Interaction capability | The UI is available in Vietnamese and English | User can switch; Vietnamese is the default | Web | BRD v1.2 |
| NFR-23 | Interaction capability | Emails use the recipient's language | The recipient's chosen language; Vietnamese if none is set | API | New |
| NFR-24 | Flexibility | The web app works on current browsers and phones | Last 2 versions of Chrome, Edge, Safari (including iOS) and Firefox; usable from a 360 px wide screen | Web | New |
| NFR-25 | Maintainability | Production problems are visible | Errors are logged and raise an alarm | API | README 1, 2 |
| NFR-26 | Constraint | Personal data is processed as Vietnamese law requires | Decree 13/2023 and the Personal Data Protection Law 2026 | Both | BRD v1.2 |
| NFR-27 | Constraint | Production cost stays at the estimate | ≈ 31 USD / month | Both | README 2 |
