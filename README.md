# eCSkwela

eCSkwela is an AI-assisted supplementary learning platform for computer science students. The prototype is designed to use interests, self-reported skills, diagnostic results, and course performance to recommend an explained sequence of available courses. See [GOALS.md](GOALS.md) and [REQUIREMENTS.md](docs/REQUIREMENTS.md).

The development checkout provides account applications and administrator MFA, professor course authoring and publication, student diagnostics and course assessments, enrollment and progress, and verified completion badges. Professors can publish private video lessons or import PDF, DOCX, and PPTX documents for extraction and review. Students can request personalised recommendations and review and save learning paths. See the [roadmap](ROADMAP.md) and [open items](OPEN_ITEMS.md) for delivery and verification status.

For development, start with the [source layout and workflow map](ARCHITECTURE.md#source-layout).

<a id="local-application"></a>

## Local quick start

If you are evaluating the project independently, follow [Run with your own Supabase project](#run-with-your-own-supabase-project).

Use Node.js `24.22.1` and npm `11.19.1`, the versions pinned in CI. For an isolated setup, use the hosted `eCSkwela-test` project. Ask the project owner for its URL and publishable key, and for a test account with the role you need for signed-in workflows. See the [approved environments](docs/TECH_STACK.md#approved-supabase-environments).

From the repository root, install dependencies and create `.env.local` if you have no existing file.

```sh
npm ci
cp .env.example .env.local
```

Edit `.env.local` before starting the app.

- Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_URL` to the `eCSkwela-test` project URL. Set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to that project's publishable key.
- For password recovery, set `PASSWORD_RECOVERY_ENCRYPTION_KEY` to a server-only base64url value generated from 32 random bytes. Use the same value across application instances for that environment. See [.env.example](.env.example) for the generation command.
- For public email callbacks, set `APP_ORIGIN` to the exact HTTPS origin without a path or trailing slash. Align the hosted Auth Site URL and templates with `/auth/confirm` and `/auth/recovery`. Loopback development can omit `APP_ORIGIN`. See the [identity workflow](docs/SYSTEM_DESIGN.md#identity-verification-and-recovery).
- Keep keys and other credentials in the local or hosted environment. Trusted administrator provisioning uses a separate owner-operated command. See [administrator MFA](docs/SYSTEM_DESIGN.md#administrator-mfa).

Start the app with `npm run dev:test` and open `http://127.0.0.1:3101`. The [launcher](scripts/start-dev.mjs) checks that the configured Supabase URLs match the target.

For a demo run, copy `.env.example` to `.env` if needed and use the demo project's own values.

| Target | Environment file | App command | Open in your browser | Worker command |
| --- | --- | --- | --- | --- |
| Isolated `eCSkwela-test` | `.env.local` | `npm run dev:test` | `http://127.0.0.1:3101` | `node --env-file=.env.local worker/authoring.ts` |
| Demo `eCSkwela` | `.env` | `npm run dev:demo` | `http://127.0.0.1:3000` | `node --env-file=.env worker/authoring.ts` |

### Hosted setup, private files, and background jobs

The database operator prepares the selected hosted project by applying and verifying the migrations for the checkout. Private file workflows also need the private `private-course-files` bucket. See the [migration workflow](docs/DATA_MODEL.md#migrations-and-version-history) and the [file and queue setup evidence](.planning/phases/03-files-and-processing/03-01-SUMMARY.md).

For private files or background jobs, add the selected project's server-only `SUPABASE_SECRET_KEY` to its environment file. Keep `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL` pointed at that same project. The worker reads `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

Start the worker for document extraction, course draft generation, or recommendation generation. Run the app and worker commands from the same table row in separate terminals. Start the worker from a shell without exported Supabase settings so Node uses the selected file.

An owning professor can then import a supported document in the Lessons tab of an editable text course and follow its extraction status there. See the [import tracer](.planning/phases/03-files-and-processing/03-03-SUMMARY.md).

Routine AI verification uses simulated responses in `eCSkwela-test`. Controlled live AI runs use `eCSkwela` and require separate worker configuration and approved spending. See the [worker's live configuration](worker/paid-job.ts) and the [OpenAI spending and test arrangement](docs/SYSTEM_DESIGN.md#openai-spending-and-test-arrangement).

## Run with your own Supabase project

Use this setup to run the app and worker locally against a hosted Supabase project you own. Use the `development` checkout, Node.js `24.22.1`, npm `11.19.1`, and the [Supabase CLI](https://supabase.com/docs/reference/cli/introduction).

1. Create a fresh hosted Supabase project. From the repository root, link the CLI to that project, preview the migrations, then apply them and check that the local and remote migration lists match. Confirm the selected project before pushing. See the [Supabase migration guide](https://supabase.com/docs/guides/deployment/database-migrations).

   ```sh
   supabase login
   supabase link
   supabase db push --remote --dry-run
   supabase db push --remote
   supabase migration list --remote
   ```

2. Install dependencies with `npm ci`. If you have no `.env.local`, run `cp .env.example .env.local`. Replace the URL and key placeholders with the values from your own project.

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   APP_ORIGIN=http://127.0.0.1:3000
   ```

   Set the server-only `SUPABASE_SECRET_KEY` for private files, worker jobs, or administrator provisioning. For password recovery, generate `PASSWORD_RECOVERY_ENCRYPTION_KEY` using the command in [.env.example](.env.example).

3. In Supabase Auth, enable email/password sign-in and set the Site URL to `http://127.0.0.1:3000`. For email confirmation and recovery, allow the corresponding callback URLs, configure email delivery, and use these links in the appropriate [email templates](https://supabase.com/docs/guides/auth/auth-email-templates).

   - Confirmation: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   - Recovery: `{{ .SiteURL }}/auth/recovery?token_hash={{ .TokenHash }}&type=recovery`

4. Run `npm run dev -- --hostname 127.0.0.1 --port 3000` and open `http://127.0.0.1:3000`. The plain `dev` script accepts your project URL. The two target-specific launchers expect the shared project URLs.

5. Create accounts and content in your project. For the first administrator, the Supabase project owner registers a confirmed Auth user's UUID in `private.administrator_provisioning_operators.user_id` through trusted database setup. Sign in as that operator with Supabase Auth and pass the session's access token as `SUPABASE_PROVISIONING_OPERATOR_TOKEN` in the provisioning shell. Keep the token private.

   Run the [trusted administrator provisioning command](scripts/provision-trusted-administrator.ts) against your project. Replace the placeholders with the confirmed administrator identity and your project reference. The command enrols the administrator's authenticator and prompts for its code.

   ```sh
   node --env-file=.env.local scripts/provision-trusted-administrator.ts \
     --project-ref YOUR_PROJECT_REF \
     --user-id ADMIN_AUTH_USER_UUID \
     --email admin@example.com \
     --setup-reference initial-admin \
     --confirm "ASSIGN ADMIN YOUR_PROJECT_REF admin@example.com"
   ```

   Sign up with separate professor and student accounts, then approve their applications as the administrator. A fresh project has its own users and needs published course content for student workflows. See the [administrator setup and approval workflow](docs/SYSTEM_DESIGN.md#administrator-mfa).

6. For private files, create a **private** Storage bucket named `private-course-files`; it is provisioned separately from the migrations. For document extraction, course draft generation, or recommendation generation, start the worker from a second terminal in the repository root. Use the same `.env.local` as the app and a shell without exported Supabase settings.

   ```sh
   node --env-file=.env.local worker/authoring.ts
   ```

   Evaluate AI flows with simulated responses. The current worker restricts live OpenAI dispatch to the existing demo project. See the [worker configuration](worker/paid-job.ts).

## Verification and demonstration

Run lint, typecheck, unit tests, and build from the repository root. The testing standards cover local parser checks, the Chromium smoke suite, hosted workflows, and live email. See the [test commands](docs/standards/TESTING.md#test-setup) and [hosted file and worker setup](docs/standards/TESTING.md#hosted-file-and-worker-tests).

The manual demo release workflow checks Auth settings and the exact migration IDs for the release commit on both hosted targets. It checks demo callback templates, runs focused callback and hosted Auth tests, and inspects selected Auth and password-recovery tables, functions, and permissions on the demo target. It then archives the source commit. The application build, deployment, app and worker runtime checks, and full schema and access verification require separate evidence. See the [release workflow](.github/workflows/demo-release.yml), [release script](scripts/check-release-auth.mjs), and [demo schema checks](scripts/check-demo-schema.sql).

Verify each release commit against its intended targets. Integrated app and worker rehearsal and actual demo mail receipt remain open. See the [recorded migration checks](OPEN_ITEMS.md#oi-014), [source package and release status](OPEN_ITEMS.md#oi-022), and [mail receipt status](OPEN_ITEMS.md#oi-003).
