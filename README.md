# eCSkwela

eCSkwela is an AI-assisted supplementary learning platform for computer science students. The prototype is designed to use interests, self-reported skills, diagnostic results, and course performance to recommend an explained sequence of available courses. See [GOALS.md](GOALS.md) and [REQUIREMENTS.md](docs/REQUIREMENTS.md).

Phase 1 provides student and professor registration, email confirmation, application status, administrator review, password sign-in and recovery, and profile settings. Administrators enrol an authenticator through trusted setup and verify it at sign-in. The development roadmap and open-items register record delivery and verification status. See [ROADMAP.md](ROADMAP.md) and [OPEN_ITEMS.md](OPEN_ITEMS.md).

For development, start with the [source layout and workflow map](ARCHITECTURE.md#source-layout).

## Local application

Use Node.js `24.22.1` and npm `11.19.1`, the versions pinned in CI. Application development uses hosted Supabase. Hosted integration and browser tests use the separate `eCSkwela-test` project. See the [approved environments](docs/TECH_STACK.md#approved-supabase-environments).

```sh
npm ci
```

For a new setup, create `.env.local` from `.env.example` and supply the intended environment values.

- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the intended hosted project's URL and publishable key.
- Set `PASSWORD_RECOVERY_ENCRYPTION_KEY` to a server-only base64url value generated from 32 random bytes. Use the same value across application instances for that environment. See [.env.example](.env.example).
- For public email callbacks, set `APP_ORIGIN` to the exact HTTPS origin without a path or trailing slash. Align the hosted Auth Site URL and templates with `/auth/confirm` and `/auth/recovery`. Loopback development can omit `APP_ORIGIN`. See the [identity workflow](docs/SYSTEM_DESIGN.md#identity-verification-and-recovery).
- Keep keys and other credentials in the local or hosted environment. Trusted administrator provisioning uses a separate owner-operated command. See [administrator MFA](docs/SYSTEM_DESIGN.md#administrator-mfa).

```sh
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to sign in or apply for a student or professor account.

## Verification and demonstration

Run lint, typecheck, unit tests, and build from the repository root. The testing standards describe the guarded hosted integration and Chromium setup and the live email checks. See [TESTING.md](docs/standards/TESTING.md).

The manual demo release workflow checks hosted Auth, callbacks, and the release schema before it packages the verified source commit. Rehearsal and acceptance depend on the recorded evidence for the applicable open items. See the [demo release workflow](.github/workflows/demo-release.yml) and [acceptance evidence](docs/REQUIREMENTS.md#acceptance-evidence).
