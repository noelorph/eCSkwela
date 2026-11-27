# eCSkwela technology stack

**Status:** Approved technology baseline. Delivery status is tracked in [OPEN_ITEMS.md](../OPEN_ITEMS.md).

**Last updated:** 2026-11-21

## Purpose and scope

eCSkwela uses Next.js for its frontend and backend, with React, TypeScript, and Tailwind CSS. Supabase provides Postgres, authentication, private file storage, and queued job delivery to a separate Node.js/TypeScript worker. The initial demonstration runs the application and worker locally with hosted Supabase and live OpenAI access.

The selected integrations are officeParser/Tesseract.js for document processing, Zod for runtime schemas, and the OpenAI TypeScript SDK with the Responses API and `gpt-6-luna`. Markdown editor/preview and React Flow/Dagre are the approved lesson and diagram choices. Vitest, Playwright, and axe are the selected verification tools; their selection is not a test result.

This file owns technology selections and their rationale. [ARCHITECTURE.md](../ARCHITECTURE.md) owns component boundaries and business-rule ownership. [GOALS.md](../GOALS.md) and [REQUIREMENTS.md](REQUIREMENTS.md) own scope and acceptance criteria. [DATA_MODEL.md](DATA_MODEL.md) owns entity definitions and migrations; [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) owns detailed interfaces and workflows.

The [ADR index](../ARCHITECTURE.md#architectural-decision-records) preserves architectural decision history, alternatives, and consequences. This file records the current technology inventory and concise reasons for its fit; it does not independently redefine the historical decisions or workflow policies.

## Approved selections

| Area | Technology | Rationale and responsibility |
| --- | --- | --- |
| Application framework | Next.js | Hosts presentation and the modular backend in one application. Retains the existing scaffold and avoids adding a separate backend web framework. |
| User interface | React | The existing Next.js interface foundation; renders the student, professor, and administrator workflows. |
| Application language | TypeScript | Retains the current application language and supports shared types and backend rule implementations. Runtime validation remains required for untrusted input. |
| Styling | Tailwind CSS | Retains the installed styling foundation. Accessible interaction and visual behaviour remain application responsibilities. |
| Runtime and package management | Node.js 24 and npm 11 | Approved initial environment for the application and worker. Retains the current development toolchain; exact versions must be recorded with verification evidence. |
| Background execution | Node.js with TypeScript | Runs the separate worker in the same repository and allows it to import shared backend validation and business-rule implementations. |
| Job delivery | Supabase Queues (`pgmq`) | Delivers work to the worker through the selected Postgres platform. Application job records separately own user-visible progress, failure, and result status. |
| Document extraction | officeParser | Initial extraction choice for text-readable PDF, DOCX, and PPTX, including available source references and processing warnings. Actual supported-format acceptance requires representative-file tests. |
| OCR | Tesseract.js through officeParser | Initial OCR choice for the required scanned and mixed-content PDFs. Required PDF handling, language data, and OCR assets must be configured and verified with sample files. |
| Runtime schema validation | Zod | Defines reusable schemas for untrusted API inputs and generated JSON. Catalogue checks, prerequisite rules, and cycle detection remain shared backend business rules. |
| Relational database | Supabase Postgres | Stores structured records and supports the approved relationships, access restrictions, uniqueness, and atomic changes. DATA_MODEL.md defines the logical schema; [OI-014](../OPEN_ITEMS.md#oi-014) tracks its executable implementation. |
| Identity service | Supabase Auth | Provides email confirmation, password recovery, sessions, and administrator TOTP MFA. Application approval, account status, roles, and ownership remain backend-controlled decisions. SYSTEM_DESIGN.md defines current access and live-session checks. |
| Authentication email delivery | Resend free plan through Supabase Auth custom SMTP | Sends confirmation and password-recovery emails from a verified domain controlled by the project. OI-003 records observed delivery and remaining verification for the approved no-cost arrangement. |
| Uploaded files | Supabase Storage with private access | Holds imported originals and other uploaded files under the approved role and ownership boundaries. SYSTEM_DESIGN.md defines authenticated Next.js file delivery, matching Storage access policies, and document/video limits; delivery status is tracked in OPEN_ITEMS.md. |
| Cookie sessions | `@supabase/ssr` | Owns cookie-based session management and refresh-token rotation in the Next.js integration. |
| Verified server contexts | `@supabase/server` | Approved for credential verification and scoped server contexts. The Phase 1 composition is described under the package baseline. Current account, ownership, and MFA checks apply independently of credential verification. |
| Data queries | `@supabase/supabase-js` | Provides the selected data-access client. Backend operations and database access restrictions continue to enforce the approved business boundaries. |
| Schema migration tooling | Supabase CLI with version-controlled SQL migrations | Tracks database changes using the selected database platform's tooling. Entity definitions and migration conventions belong in `DATA_MODEL.md`. |
| Text-lesson authoring | Markdown editor with preview | Keeps imported and manually authored lessons editable, including headings, code blocks, and tables. Original files and source references remain separate preserved records. |
| Text-lesson rendering | `react-markdown` with `remark-gfm`, raw HTML disabled | Renders Markdown and tables through the selected React interface. Rendering follows the input, link, media, and content-safety rules in SYSTEM_DESIGN.md. |
| Video lessons | Browser-native video player with private Supabase Storage MP4 files | Reuses the selected storage and authenticated file-delivery boundary. SYSTEM_DESIGN.md owns media limits, authorised range requests, captions, descriptive transcripts, and accessibility requirements. |
| AI integration | Official OpenAI TypeScript SDK (`openai`) and Responses API | Uses the selected TypeScript environment and supports structured outputs for validation with Zod. Requests remain subject to backend business rules and human review. |
| Initial AI model | `gpt-6-luna` | Initial choice for recommendations, course drafting, and text-course assessment drafting within the shared $5 testing and demonstration allocation. Quality, latency, and actual request cost require live verification. |
| Path diagrams | React Flow (`@xyflow/react`) and Dagre (`@dagrejs/dagre`) | Provides interactive course navigation and automatic directed-graph layout. The required equivalent course list uses the same saved path and progress records. Manual graph editing remains outside the scope. |
| Business-rule and integration tests | Vitest | Tests shared backend rules and critical integration behaviour, including authorisation, grading, completion, graph validation, imports, and history preservation. |
| Complete workflow tests | Playwright | Verifies administrator, professor, and student journeys in a real browser. Includes behaviour that unit tests cannot establish. |
| Automated accessibility checks | `@axe-core/playwright` | Adds automated accessibility checks to browser workflows. Manual keyboard and screen-reader checks remain required. |
| Static and build checks | ESLint, TypeScript checks, and the Next.js build | The repository provides separate lint, typecheck, and build commands. The typecheck generates the Next.js route types before running TypeScript. |
| Initial demonstration arrangement | Local application and worker; hosted Supabase and live OpenAI | Uses the development machine as the initial demonstration environment. Requires internet access. Services outside OpenAI must stay within available free allocations; any additional paid service requires a separate decision. |
| Isolated database testing | Existing hosted `eCSkwela-test` project | Separate target for migration, permission, and integration tests, with its own data, Auth users, Storage, Queues, and credentials. A local Supabase/Docker stack is excluded. |

Next.js backend operations and the Node.js/TypeScript worker use the component owners in `ARCHITECTURE.md`. Supabase Queues supplies persisted job delivery. Work claiming, visibility timeouts, retry bounds, and duplicate-work protection belong in `SYSTEM_DESIGN.md`; queue delivery does not replace the application job record or its ownership checks.

The selections above are approved design choices. Package presence and advertised library capabilities do not establish runtime correctness or acceptance. [OPEN_ITEMS.md](../OPEN_ITEMS.md) tracks package/configuration implementation and the required evidence.

## Authentication email arrangement

The approved authentication email provider is Resend's free plan, configured as the custom SMTP transport for Supabase Auth. Supabase Auth continues to own confirmation and password-recovery authorisations; the application uses the approved identity and access workflows in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md#identity-verification-and-recovery). See the [Resend Supabase SMTP guide](https://resend.com/docs/send-with-supabase-smtp) for the provider integration and verified-domain requirement.

The sender must use a domain whose DNS records the project can control and verify. A GitHub Student Developer Pack domain offer is a possible no-cost route, conditional on student approval, eligibility, redemption, available domain terms, and suitable DNS control; it is not an established resource. Recheck the [student offers](https://education.github.com/pack), [Resend domain requirements](https://resend.com/docs/dashboard/domains/introduction), and [current plan limits](https://resend.com/pricing) before setup.

Use verified free allocations for domain and service costs. A later proposal for paid registration, renewal, provider upgrades, or overages requires the separate OI-006 decision. Record SMTP configuration and actual receipt for the intended environment, including confirmation and recovery link behaviour. See [OI-003](../OPEN_ITEMS.md#oi-003) for the isolated test result and remaining demo verification.

## AI pricing and verification baseline

The approved 2026-11-16 pricing snapshot recorded Standard short-context text rates for `gpt-6-luna` of $0.10 per million input tokens and $0.50 per million output tokens, with a short-context boundary of 272K input tokens. That boundary is not an application input cap. The [OpenAI pricing documentation](https://developers.openai.com/api/docs/pricing) is the reference for applicable cached-input, cache-write, context, and processing-mode rates. This reconciliation does not refresh that historical snapshot or establish current live pricing; future pricing/usage evidence is tracked in [OI-027](../OPEN_ITEMS.md#oi-027).

[SYSTEM_DESIGN.md](SYSTEM_DESIGN.md#ai-request-bounds) owns the approved request mode and token bounds; its [spending contract](SYSTEM_DESIGN.md#openai-spending-and-test-arrangement) owns phase ceilings, reservations, retries, reconciliation, and the governing $5 allocation. [DATA_MODEL.md](DATA_MODEL.md#sources-processing-spending-and-audit) owns the spending records and exact numeric representation. Model or price changes require a valid updated cost basis before paid work; implementation and live evidence are tracked in OPEN_ITEMS.md.

Structured outputs constrain the response shape. The application still handles refusals, incomplete responses, and API errors and validates catalogue and prerequisite rules. Grading, completion, publication, and path acceptance retain their existing owners and review requirements.

## Existing package baseline

The Phase 1 inventory reflects the declarations at commit `4c4e2bc` on 2026-11-21. The exact dependency resolution is recorded in the lockfile. See [package.json](../package.json) and [package-lock.json](../package-lock.json).

| Packages | Declared version |
| --- | --- |
| `next` | `16.4.6` |
| `react`, `react-dom` | `19.3.0` |
| `typescript` | `^5` |
| `tailwindcss`, `@tailwindcss/turbopack` | `4.3.3` |
| `@supabase/supabase-js` | `2.119.0` |
| `@supabase/ssr` | `0.12.7` |
| `@supabase/server` | `1.9.2` |
| `zod` | `4.6.7` |
| `vitest` | `4.1.12` |
| `@playwright/test` | `1.65.0` |
| `@axe-core/playwright` | `4.14.0` |
| `eslint` | `^9` |
| `eslint-config-next` | `16.4.6` |

Phase 1 uses `@supabase/ssr` for cookie-aware clients and session refresh. The access module verifies the user through `@supabase/supabase-js` `getUser()` and reads current access through the database. `@supabase/server` is declared for the approved composition. The implementation status of that composition is tracked in OI-015. See the [server client](../src/infrastructure/supabase/server.ts), [current access module](../src/features/accounts/access/queries/read-current-access.server.ts), and [OI-015](../OPEN_ITEMS.md#oi-015).

The CI and demo release workflows pin Node.js `24.22.1` and npm `11.19.1`. The demo release workflow also pins Supabase CLI `3.2.0`, the version recorded in the Phase 1 tooling evidence. Record the exact runtime, browser, and measurement environment used for verification. See [CI](../.github/workflows/ci.yml), the [demo release workflow](../.github/workflows/demo-release.yml), and [testing standards](standards/TESTING.md).

A local Supabase stack is excluded for the development machine because of its Docker resource and thermal impact. The approved isolated database target is the existing hosted `eCSkwela-test` project. This constraint does not change the approved local Next.js application and worker with hosted Supabase; OCR and other worker tasks still consume local CPU.

## Approved Supabase environments

| Purpose | Project | Project reference | Region | Observed Postgres version |
| --- | --- | --- | --- | --- |
| Development and demonstration | [eCSkwela](https://supabase.com/dashboard/project/mabcyssdrnklhzvizoof) | `mabcyssdrnklhzvizoof` | `ap-southeast-2` | `17.11.0.019` |
| Isolated database tests | [eCSkwela-test](https://supabase.com/dashboard/project/hoshihrcjuklyyhacktd) | `hoshihrcjuklyyhacktd` | `ap-southeast-2` | `17.12.0.000` |

Project names, references, region, and database versions were observed through the connected Supabase account on 2026-11-16. Both projects reported healthy status. That does not establish schema readiness, application connectivity, or billing-plan verification. Record actual versions again with verification evidence.

Application and worker configuration must select the intended environment and keep its data and credentials separate. Project references identify targets; they are not credentials. Keys and connection secrets do not belong in documentation. The shared $5 OpenAI allocation remains one testing-and-demonstration budget across both environments.

## Open items

Outstanding decisions, human inputs, implementation, verification, and deferred work are tracked only in [OPEN_ITEMS.md](../OPEN_ITEMS.md), with responsible roles and the milestones each item must precede. Current tool choices and historical observations above remain the approved baseline, not evidence of completed integrations.

## Technical references

- [Next.js backend capabilities](https://nextjs.org/docs/app/guides/backend-for-frontend). Implementation must also follow the version-specific guides installed under `node_modules/next/dist/docs/`, as required by `AGENTS.md`.
- [Supabase Postgres](https://supabase.com/docs/guides/database), [Auth](https://supabase.com/docs/guides/auth), and [Storage](https://supabase.com/docs/guides/storage). Product selection does not replace the required application, data, and file access checks.
- [Supabase Queues](https://supabase.com/docs/guides/queues) and [database migrations](https://supabase.com/docs/guides/deployment/database-migrations). Implementation must follow the installed CLI version's supported commands.
- The installed `node_modules/@supabase/server/docs/ssr-frameworks.md` describes composition with `@supabase/ssr`. Its cookie-session and credential-verification responsibilities remain distinct.
- [officeParser extraction and OCR](https://github.com/harshankur/officeParser) and [Tesseract.js scope](https://github.com/naptha/tesseract.js#project-scope). Tesseract.js recognises images; the document-processing integration must handle PDF input before recognition.
- [Zod runtime validation](https://zod.dev/). Schema validation supports, but does not replace, the backend business-rule checks.
- [OpenAI TypeScript SDK](https://github.com/openai/openai-node), [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), and [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs). Live integration evidence remains required for each AI workflow.
- [React Flow automatic layout](https://reactflow.dev/learn/layouting/layouting) and [accessibility](https://reactflow.dev/learn/advanced-use/accessibility). Library features support application accessibility work; they do not establish WCAG 2.2 AA conformance by themselves.
- [Next.js testing guidance](https://nextjs.org/docs/app/guides/testing) and [Playwright accessibility testing](https://playwright.dev/docs/accessibility-testing). Async Server Component workflows use browser tests; business-rule tests use Vitest.
- [react-markdown](https://github.com/remarkjs/react-markdown) and [remark-gfm](https://github.com/remarkjs/remark-gfm). Raw HTML remains disabled in the selected rendering approach.
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases). Node.js 24 is the selected LTS runtime; delivery and compatibility evidence are tracked in OPEN_ITEMS.md.

Production deployment remains outside the release scope. The framework choice introduces no additional paid-service approval or operational guarantee.
