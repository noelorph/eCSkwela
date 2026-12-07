# eCSkwela

eCSkwela is an AI-assisted supplementary learning platform for computer science students. The prototype is designed to use interests, self-reported skills, diagnostic results, and course performance to recommend an explained sequence of available courses. See [GOALS.md](GOALS.md) and [REQUIREMENTS.md](docs/REQUIREMENTS.md).

The development checkout provides account applications and administrator MFA, professor course authoring and publication, student diagnostics and course assessments, enrollment and progress, and verified completion badges. Professors can publish private video lessons or import PDF, DOCX, and PPTX documents for extraction and review. Personalised recommendations and saved paths are planned in Phase 4. See the [roadmap](ROADMAP.md) and [open items](OPEN_ITEMS.md).

For development, start with the [source layout and workflow map](ARCHITECTURE.md#source-layout).

## Local application

Use Node.js `24.22.1` and npm `11.19.1`, the versions pinned in CI. Application development uses hosted Supabase. Hosted integration and browser tests use the separate `eCSkwela-test` project. See the [approved environments](docs/TECH_STACK.md#approved-supabase-environments).

```sh
npm ci
```

For a new setup, copy `.env.example` to the file for your target and supply that project's values. The target-specific launcher checks the configured Supabase URLs and binds the app to the matching loopback address. See the [launcher](scripts/start-dev.mjs).

- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the intended hosted project's URL and publishable key.
- Set `PASSWORD_RECOVERY_ENCRYPTION_KEY` to a server-only base64url value generated from 32 random bytes. Use the same value across application instances for that environment. See [.env.example](.env.example).
- For public email callbacks, set `APP_ORIGIN` to the exact HTTPS origin without a path or trailing slash. Align the hosted Auth Site URL and templates with `/auth/confirm` and `/auth/recovery`. Loopback development can omit `APP_ORIGIN`. See the [identity workflow](docs/SYSTEM_DESIGN.md#identity-verification-and-recovery).
- Keep keys and other credentials in the local or hosted environment. Trusted administrator provisioning uses a separate owner-operated command. See [administrator MFA](docs/SYSTEM_DESIGN.md#administrator-mfa).

| Target | Environment file | App command | Open in your browser | Extraction worker command |
| --- | --- | --- | --- | --- |
| Isolated `eCSkwela-test` | `.env.local` | `npm run dev:test` | `http://127.0.0.1:3101` | `node --env-file=.env.local worker/authoring.ts` |
| Demo `eCSkwela` | `.env` | `npm run dev:demo` | `http://127.0.0.1:3000` | `node --env-file=.env worker/authoring.ts` |

### Private files and the extraction worker

File and extraction workflows need the approved file and queue migrations and the private `private-course-files` bucket on the selected project. For the app, set `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL` to the same project origin and supply its server-only `SUPABASE_SECRET_KEY`. The worker uses `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` for that project. Verify the effective project settings for both processes before starting them. See the [file and queue setup evidence](.planning/phases/03-files-and-processing/03-01-SUMMARY.md).

For extraction, run the app and worker commands from the same row in separate terminals. Start the worker from a shell without Supabase environment overrides so Node loads the values from the selected file.

An owning professor can then import a supported document in the Lessons tab of an editable text course and follow its extraction status there. See the [import tracer](.planning/phases/03-files-and-processing/03-03-SUMMARY.md).

## Verification and demonstration

Run lint, typecheck, unit tests, and build from the repository root. The testing standards cover local parser checks, the Chromium smoke suite, hosted workflows, and live email. See the [test commands](docs/standards/TESTING.md#test-setup) and [hosted file and worker setup](docs/standards/TESTING.md#hosted-file-and-worker-tests).

The manual demo release workflow checks Auth settings and the exact migration IDs for the release commit on both hosted targets. It checks demo callback templates, runs focused callback and hosted Auth tests, and inspects selected Auth and password-recovery tables, functions, and permissions on the demo target. It then archives the source commit. The application build, deployment, app and worker runtime checks, and full schema and access verification require separate evidence. See the [release workflow](.github/workflows/demo-release.yml), [release script](scripts/check-release-auth.mjs), and [demo schema checks](scripts/check-demo-schema.sql).

Verify each release commit against its intended targets. Integrated app and worker rehearsal and actual demo mail receipt remain open. See the [recorded migration checks](OPEN_ITEMS.md#oi-014), [source package and release status](OPEN_ITEMS.md#oi-022), and [mail receipt status](OPEN_ITEMS.md#oi-003).
