---
id: adr-0008
status: accepted
date: 2026-11-29
---

# ADR 0008: Angular for the web app

## Context

The web app is a single-page app for three roles (Admin, HR, Employee). Most screens are forms and tables: employee records, contracts, attendance, leave requests, approvals and reports. The menu and routes depend on the role. The UI is in Vietnamese and English, must work on phones from 360 px wide, and must load in 3 s or less on 4G. The API is built with NestJS, and the same small team builds both sides.

## Decision

Build the web app with Angular and TypeScript, using Angular Material for components, Reactive Forms for forms, Angular Router with role guards, and RxJS. Every module is a lazy-loaded route. The build is static files served from S3 through CloudFront.

## Alternatives

- **React (with Vite or Next.js):** rejected. Routing, forms, state and component libraries each have to be chosen and kept compatible, which is a set of decisions and upgrades to maintain for a small team. Next.js server rendering adds a server, which conflicts with static hosting and the serverless setup.
- **Vue:** rejected. Smaller choice of form and table component libraries at the level of Angular Material, and the same "choose each piece" cost as React, only less of it.

## Consequences

- Routing, forms, HTTP and testing come from one framework and are upgraded together.
- NestJS was designed after Angular: modules, dependency injection and decorators work the same way, so moving between the web app and the API is easy.
- Reactive Forms handle the many validated HR forms without an extra library.
- Angular bundles are larger than minimal React or Vue bundles. Lazy-loaded routes and a build size budget in CI protect the 3 s first load.
- Angular has a major release about every 6 months, so an upgrade must be planned about once a year to stay on a supported version.
- Changing framework later means rewriting the whole web app.
