# eCSkwela technology stack

**Status:** Technology baseline approved; implementation verification and detailed policy settings pending.

**Last updated:** 2026-11-17

## Purpose and scope

eCSkwela uses Next.js for its frontend and backend, with React, TypeScript, and Tailwind CSS. Supabase provides Postgres, authentication, private file storage, and queued job delivery to a separate Node.js/TypeScript worker. The initial demonstration runs the application and worker locally with hosted Supabase and live OpenAI access.

officeParser and Tesseract.js handle document processing, Zod validates input and generated JSON, and the OpenAI TypeScript SDK uses the Responses API with `gpt-6-luna`. Markdown lessons use an editor and preview. React Flow and Dagre render path diagrams. Vitest, Playwright, and axe support verification.

This file owns technology selections and their rationale. [ARCHITECTURE.md](ARCHITECTURE.md) owns component boundaries and business-rule ownership. [GOALS.md](GOALS.md) and [REQUIREMENTS.md](REQUIREMENTS.md) own scope and acceptance criteria. [DATA_MODEL.md](DATA_MODEL.md) owns entity definitions and migrations; [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md) owns detailed interfaces and workflows.

The [ADR index](ARCHITECTURE.md#architectural-decision-records) preserves architectural decision history, alternatives, and consequences. This file records the current technology inventory and concise reasons for its fit; it does not independently redefine the historical decisions or workflow policies.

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
| Relational database | Supabase Postgres | Stores structured records and supports the approved relationships, access restrictions, uniqueness, and atomic changes. DATA_MODEL.md defines the logical schema; executable migrations remain pending. |
| Identity service | Supabase Auth | Provides email confirmation, password recovery, sessions, and administrator TOTP MFA. Application approval, account status, roles, and ownership remain backend-controlled decisions. SYSTEM_DESIGN.md defines current access and live-session checks. |
| Uploaded files | Supabase Storage with private access | Holds imported originals and other uploaded files under the approved role and ownership boundaries. SYSTEM_DESIGN.md defines authenticated Next.js file delivery, matching Storage access policies, and document/video limits; upload and streaming configuration still require implementation and verification. |
| Cookie sessions | `@supabase/ssr` | Owns cookie-based session management and refresh-token rotation in the Next.js integration. |
| Verified server contexts | `@supabase/server` | Verifies credentials and supplies appropriate server contexts. Identity verification does not replace current account-status, role, ownership, or MFA checks. Privileged access remains restricted to authorised backend work. |
| Data queries | `@supabase/supabase-js` | Provides the selected data-access client. Backend operations and database access restrictions continue to enforce the approved business boundaries. |
| Schema migration tooling | Supabase CLI with version-controlled SQL migrations | Tracks database changes using the selected database platform's tooling. Entity definitions and migration conventions belong in `DATA_MODEL.md`. |
| Text-lesson authoring | Markdown editor with preview | Keeps imported and manually authored lessons editable, including headings, code blocks, and tables. Original files and source references remain separate preserved records. |
| Text-lesson rendering | `react-markdown` with `remark-gfm`, raw HTML disabled | Renders Markdown and tables through the selected React interface. Input, links, media references, and rendered content still require the validation and safety rules in `SYSTEM_DESIGN.md`. |
| Video lessons | Browser-native video player with private Supabase Storage MP4 files | Reuses the selected storage and authenticated file-delivery boundary. SYSTEM_DESIGN.md owns the 25 MiB limit, authorised range requests, captions, descriptive transcripts, and accessibility checks. |
| AI integration | Official OpenAI TypeScript SDK (`openai`) and Responses API | Uses the selected TypeScript environment and supports structured outputs for validation with Zod. Requests remain subject to backend business rules and human review. |
| Initial AI model | `gpt-6-luna` | Initial choice for recommendations, course drafting, and text-course assessment drafting within the shared $5 testing and demonstration allocation. Quality, latency, and actual request cost require live verification. |
| Path diagrams | React Flow (`@xyflow/react`) and Dagre (`@dagrejs/dagre`) | Provides interactive course navigation and automatic directed-graph layout. The required equivalent course list uses the same saved path and progress records. Manual graph editing remains outside the scope. |
| Business-rule and integration tests | Vitest | Tests shared backend rules and critical integration behaviour, including authorisation, grading, completion, graph validation, imports, and history preservation. |
| Complete workflow tests | Playwright | Verifies administrator, professor, and student journeys in a real browser. Includes behaviour that unit tests cannot establish. |
| Automated accessibility checks | `@axe-core/playwright` | Adds automated accessibility checks to browser workflows. Manual keyboard and screen-reader checks remain required. |
| Static and build checks | ESLint, TypeScript checks, and the Next.js build | Retains the existing lint and build tools and adds explicit type verification to the required check suite during implementation. |
| Initial demonstration arrangement | Local application and worker; hosted Supabase and live OpenAI | Uses the development machine as the initial demonstration environment. Requires internet access. Services outside OpenAI must stay within available free allocations; any additional paid service requires a separate decision. |
| Isolated database testing | Existing hosted `eCSkwela-test` project | Separate target for migration, permission, and integration tests, with its own data, Auth users, Storage, Queues, and credentials. A local Supabase/Docker stack is excluded. |

Next.js backend operations and the Node.js/TypeScript worker use the component owners in `ARCHITECTURE.md`. Supabase Queues supplies persisted job delivery. Work claiming, visibility timeouts, retry bounds, and duplicate-work protection belong in `SYSTEM_DESIGN.md`; queue delivery does not replace the application job record or its ownership checks.

The selections above are approved technology choices. This documentation task does not install their packages. Compatible versions must be verified and pinned during implementation, and tool selection alone does not establish extraction quality, OCR accuracy, model suitability, processing speed, or accessibility conformance.

## AI pricing and verification baseline

As checked on 2026-11-16, the [OpenAI pricing documentation](https://developers.openai.com/api/docs/pricing) lists Standard short-context text pricing for `gpt-6-luna` at $0.10 per million input tokens and $0.50 per million output tokens. The published short-context tier applies to requests with at most 272K input tokens; this pricing boundary is not an approved application input limit. Cached inputs, cache writes, long-context requests, and other processing modes have separate rates.

Actual spending controls must account for all billable usage, including reasoning tokens and explicit user-requested retries. Approved Standard text requests with low reasoning effort, workflow token caps, phase ceilings, held funds, the single real-spending ledger, mocked versus live testing, and one paid attempt per job are defined in [SYSTEM_DESIGN.md](SYSTEM_DESIGN.md). Exact token-counting, reservation arithmetic, numeric precision, and provider reconciliation require implementation and verification. SDK automatic paid retries must be disabled and verified during implementation. Model or price changes require updating the cost assumptions before paid work proceeds. The $5 total remains the governing constraint.

Structured outputs constrain the response shape. The application still handles refusals, incomplete responses, and API errors and validates catalogue and prerequisite rules. Grading, completion, publication, and path acceptance retain their existing owners and review requirements.

## Existing package baseline

These declarations were read from [package.json](../package.json) on 2026-11-16. The application selections above are approved; this inventory does not independently approve every installed package or its eventual role. Exact dependency resolution remains in [package-lock.json](../package-lock.json).

| Packages | Declared version |
| --- | --- |
| `next` | `16.4.6` |
| `react`, `react-dom` | `19.3.0` |
| `typescript` | `^5` |
| `tailwindcss`, `@tailwindcss/turbopack` | `4.3.3` |
| `@supabase/supabase-js` | `2.119.0` |
| `@supabase/ssr` | `0.12.7` |
| `@supabase/server` | `1.9.2` |
| `eslint` | `^9` |
| `eslint-config-next` | `16.4.6` |

The repository currently has Supabase browser and server clients and a session-refresh proxy using `@supabase/ssr`. The approved library responsibilities are listed above; their composition still requires implementation. The package inventory is not evidence that approval checks, MFA enforcement, database policies, or file permissions have been implemented.

The observed local runtime was Node.js `24.22.1` with npm `11.19.1`. These observations establish the starting environment, not a compatibility or performance result. Exact hardware, operating system, network, browser versions, and measurements must accompany later verification evidence.

A local Supabase stack is excluded for the development machine because of its Docker resource and thermal impact. The approved isolated database target is the existing hosted `eCSkwela-test` project. This constraint does not change the approved local Next.js application and worker with hosted Supabase; OCR and other worker tasks still consume local CPU.

## Approved Supabase environments

| Purpose | Project | Project reference | Region | Observed Postgres version |
| --- | --- | --- | --- | --- |
| Development and demonstration | [eCSkwela](https://supabase.com/dashboard/project/mabcyssdrnklhzvizoof) | `mabcyssdrnklhzvizoof` | `ap-southeast-2` | `17.11.0.019` |
| Isolated database tests | [eCSkwela-test](https://supabase.com/dashboard/project/hoshihrcjuklyyhacktd) | `hoshihrcjuklyyhacktd` | `ap-southeast-2` | `17.12.0.000` |

Project names, references, region, and database versions were observed through the connected Supabase account on 2026-11-16. Both projects reported healthy status. That does not establish schema readiness, application connectivity, or billing-plan verification. Record actual versions again with verification evidence.

Application and worker configuration must select the intended environment and keep its data and credentials separate. Project references identify targets; they are not credentials. Keys and connection secrets do not belong in documentation. The shared $5 OpenAI allocation remains one testing-and-demonstration budget across both environments.

## Remaining definitions and verification

| Area | Outstanding decision |
| --- | --- |
| Execution environment | Reproducible launch and setup instructions, secure transport configuration, and exact hardware, network, and browser details for the approved initial environment. |
| Background worker | Configure and verify Supabase Queues and the approved claim, renewal, deadline, retry, and recovery rules in SYSTEM_DESIGN.md. |
| Document extraction | Compatible officeParser version, extraction configuration, representative fixtures, and source-reference verification. |
| OCR | Prepare English language data and PDF/OCR assets for the approved officeParser/Tesseract.js integration; verify extraction quality, limits, cancellation, and resource use. |
| AI verification | Compatible SDK version, model-version recording, actual request costs, and evidence for quality and latency using the approved model and API. |
| Content rendering | Allowed Markdown features, link and media validation, sanitisation boundaries, and editor and preview behaviour. Markdown, react-markdown, remark-gfm, and disabled raw HTML are approved. |
| Path diagrams | Compatible library versions and application-specific configuration for the approved React Flow/Dagre combination and equivalent course list. |
| Data access and migrations | Schema, access restrictions, migration conventions, and transactional operations using the approved Supabase libraries and CLI tooling. |
| Identity and media integrations | Email-delivery provider/sender, callback and recovery verification, MFA factor recovery/reset, and verification of approved private-video playback, seeking, and accessible alternatives. Supabase email confirmation/recovery and administrator TOTP are approved. |
| Verification setup | Import fixtures, reference browsers and hardware, performance measurement methods, and configuration for the approved test tools. |
| Isolated test database | Configure and verify the approved hosted eCSkwela-test target, migrations, permissions, and fixtures. A local Supabase/Docker stack is excluded for the development machine. |
| Hosting and costs | Verify that the selected hosted resources fit available free allocations. Any additional paid service remains an explicit decision. |

Library support claims require representative import checks before the supported-format requirements can be counted as passed. Performance, security, and accessibility targets likewise require the evidence defined in `REQUIREMENTS.md`.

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
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases). Node.js 24 is an LTS release; the selected runtime still requires application and dependency verification.

Production deployment remains outside the release scope. The framework choice introduces no additional paid-service approval or operational guarantee.
