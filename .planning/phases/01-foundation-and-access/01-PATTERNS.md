# Phase 1: Foundation and access - Pattern Map

**Mapped:** 2026-11-18
**Files classified:** 17 implementation/config/test surfaces (route groups are grouped)
**Analogs found:** 6 / 17

## File Classification

| New/modified file or group | Role | Data flow | Closest tracked analog | Match quality |
|---|---|---|---|---|
| `src/lib/supabase/server.ts` | service factory | request-response | itself | exact, modify |
| `src/lib/supabase/client.ts` | service factory | request-response | itself | exact, preserve/use |
| `src/proxy.ts` | middleware | request-response | itself | exact, modify cautiously |
| `src/lib/access/require-access.ts` | utility/access boundary | request-response | `src/lib/supabase/server.ts` | partial |
| `src/lib/accounts/*.ts` | service | CRUD/transactional | none | none |
| `src/lib/validation/auth.ts` | validation utility | transform | none | none |
| `src/app/actions/{auth,account,admin}.ts` | server action/controller | request-response | none | none |
| `src/app/(account)/**/page.tsx` | page/component | request-response | `src/app/page.tsx` | role-match only |
| `src/app/(admin)/**/page.tsx` | page/component | request-response | `src/app/page.tsx` | role-match only |
| account/admin form and header components | client component | request-response | none | none |
| `src/app/layout.tsx` | root layout/config | request-response | itself | exact, modify |
| `src/app/page.tsx` | public entry page | request-response | itself | exact, replace starter |
| `src/styles/globals.css` | global style config | transform | itself | exact, modify |
| `supabase/migrations/<generated>_foundation_access.sql` | migration | transactional CRUD | none | none |
| `vitest.config.mts`, `playwright.config.ts` | test config | batch | none | none |
| `tests/fixtures/phase1.ts` | test fixture | CRUD | none | none |
| `tests/integration/{access-boundary,mfa-recovery}.test.ts`, `tests/e2e/account-access.spec.ts` | tests | request-response | none | none |

`src/**` is the entire tracked application source at mapping time; no tracked route handler, Server Action, database migration, UI component, schema, or test exists. Do not treat installed `node_modules` examples as editable project analogs.

## Pattern Assignments

### `src/lib/supabase/server.ts` and `src/lib/supabase/client.ts` (service factories, request-response)

**Tracked analogs:** `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`

**Imports and server cookie bridge** (`src/lib/supabase/server.ts:1-25`):

```ts
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Components cannot write cookies; the proxy refreshes them.
          }
        },
      },
    },
  );
}
```

**Browser-factory pattern** (`src/lib/supabase/client.ts:1-9`):

```ts
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
```

Retain the SSR cookie lifecycle. The research-selected verified credential/context composition (`@supabase/server/core`) and current-access/live-session check are new code, not represented by a tracked source analog. Keep privileged clients server-only; do not add one to the browser factory.

### `src/proxy.ts` (middleware, request-response)

**Tracked analog:** `src/proxy.ts`

**Cookie refresh pattern** (`src/proxy.ts:1-35`):

```ts
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(/* URL/key */, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([name, value]) =>
          response.headers.set(name, value),
        );
      },
    },
  });

  await supabase.auth.getClaims();
  return response;
}
```

Keep this as cookie refresh/optimistic routing only. It is not the authorization analog: every protected page/action/handler must independently invoke the new server access boundary. Preserve the existing `config.matcher` at `src/proxy.ts:34-35` when expanding only intentional paths.

### `src/lib/access/require-access.ts` (utility/access boundary, request-response)

**Closest tracked analog:** `src/lib/supabase/server.ts:1-25` (SSR client construction only; partial match).

Copy its async cookie-aware factory usage and imports. There is no existing authorization helper, error envelope, role guard, live-session lookup, or safe DTO pattern. This file is a new authoritative boundary: verified claims, current protected access, session liveness, ownership/role/AAL2 checks, and constrained serializable return shape must be designed from `01-RESEARCH.md` and the source security contract, not inferred from `proxy.ts`.

### `src/app/(account)/**/page.tsx`, `src/app/(admin)/**/page.tsx`, `src/app/page.tsx` (pages/components, request-response)

**Tracked analog:** `src/app/page.tsx:1-52` (only a generic App Router default page; role match, not an auth/UI match).

**Default page export pattern** (`src/app/page.tsx:1-3`):

```tsx
import Image from "next/image";

export default function Home() {
```

Use the default-export page convention, but replace the starter content rather than extending its Next.js marketing UI. There is no tracked form, client component, semantic dialog/menu, account header, responsive table/card, loading, error, or accessibility-focus analog. Build the UI directly from `01-UI-SPEC.md`: semantic HTML/Tailwind/Geist only, native form/fieldset/table/details/link/button controls first, and no added UI library.

### `src/app/layout.tsx` and `src/styles/globals.css` (layout/style config, transform)

**Tracked analogs:** `src/app/layout.tsx`, `src/styles/globals.css`

**Root font/layout pattern** (`src/app/layout.tsx:1-30`):

```tsx
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../styles/globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
```

**Tailwind entry/token pattern** (`src/styles/globals.css:1-14`):

```css
@import "tailwindcss";

:root {
  --background: #ffffff;
  --foreground: #171717;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}
```

Retain Geist and the Tailwind 4 entry point. Phase styling should replace the starter dark-mode assumptions with the UI contract’s deliberately light semantic surfaces; do not introduce fonts or a design-system dependency.

### Services, validation, actions, migration, and tests (new patterns)

No tracked analog exists for `src/lib/accounts/*.ts`, `src/lib/validation/auth.ts`, `src/app/actions/*.ts`, migration SQL, or testing configuration/fixtures/specs. Follow the research boundary rather than making a local pattern appear to exist:

- Server Actions are thin untrusted request boundaries: validate `FormData`, authorize again inside the action, call the responsible server/account rule, and return only safe serializable state. The installed Next 16 forms guide makes authorization inside every action mandatory.
- A generated, ordered migration must own schema/RLS/trigger/function changes. Do not create direct Auth-schema mutations or a public factor-reset path while OI-004 lacks the pre-reset revoke-and-confirm proof.
- Test files/config are Wave 0 additions, not current test conventions. Target only hosted `eCSkwela-test` (`hoshihrcjuklyyhacktd`) with run-scoped fixtures after the approved setup task; no local Supabase/Docker fallback.

## Shared Patterns

### Imports and TypeScript

**Source:** `src/lib/supabase/server.ts:1-2`, `src/app/layout.tsx:1-3`

Use ESM imports, double quotes, semicolons, two-space indentation, and `import type` for type-only imports. Use `@/src/...` for non-nearby shared modules once new feature folders exist; current starter files only demonstrate nearby relative imports.

### Session refresh versus authorization

**Source:** `src/proxy.ts:25-35`

```ts
await supabase.auth.getClaims();
return response;
```

This is a refresh boundary only. The shared access utility must be called at every protected server/data/file entry point; page visibility and proxy routing never confer authority.

### Error and validation handling

**Source:** none in tracked application code.

Adopt the locked contracts, not an invented local convention: validate untrusted `FormData` at the action boundary; retain only non-secret values after validation failures; return safe applicant-facing error/recovery text; never return provider errors, tokens, TOTP values, SMTP details, or audit fields. No centralized error utility exists yet.

### Accessibility and responsive UI

**Source:** none in tracked UI code.

Follow `01-UI-SPEC.md` exactly: labelled native controls, focusable linked error summary, 44px controls, a visible focus ring, desktop table/mobile labelled cards, and a text-only clean academic interface. This is a new design pattern; `src/app/page.tsx` has no reusable accessibility component structure.

## No Analog Found

| Surface | Role | Data flow | Reason |
|---|---|---|---|
| verified `requireAccess` boundary | utility | request-response | Starter has only SSR client creation and proxy refresh. |
| accounts/domain services and Zod schemas | service/validation | CRUD/transform | No domain modules or validators are tracked. |
| server actions and protected route handlers | controller | request-response | No actions or route handlers are tracked. |
| account/admin UI components and route groups | component/page | request-response | Starter has no reusable application UI. |
| access/auth migration and RLS | migration | transactional CRUD | No `supabase/` source is tracked. |
| Vitest/Playwright configuration, fixtures, integration/e2e tests | config/test | batch/request-response | No tests or test configuration are tracked. |

## Metadata

**Analog search scope:** tracked `src/`, `supabase/`, `tests/`, root configuration, and Phase 1 artifacts
**Tracked source files scanned:** 6 application files
**Installed documentation consulted:** Next 16 proxy/auth/forms/cookies/route guides; installed packages are reference-only, never analog paths
**Pattern extraction date:** 2026-11-18
