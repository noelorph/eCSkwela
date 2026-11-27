# TypeScript guidelines

Applies to the application and worker. See [CODING_STANDARDS.md](CODING_STANDARDS.md) for naming and modules, and [TESTING.md](TESTING.md) for checks.

## Compiler and modules

- Write new application and worker code in `.ts`; use `.tsx` when the file contains JSX.
- Preserve [tsconfig.json](../../tsconfig.json), including `strict: true`. Fix errors without weakening checks or enabling `ignoreBuildErrors`.
- Use ES module imports and `import type` for imports used only as types. Prefer named exports; keep default exports where Next.js requires them.
- Use relative imports nearby. The `@/*` alias maps to the repository root: use paths such as `@/src/features/accounts/access/queries/read-current-access.server` when crossing feature boundaries. TypeScript paths do not rewrite runtime imports; verify worker alias support separately.
- Use the installed Next.js route helpers, such as `LayoutProps`, when applicable. Generate framework types before standalone type checking; never hand-edit `next-env.d.ts` or `.next/types`.

## Types that explain the data

- Infer obvious local values and component return types. Declare parameter and return types for exported business operations and shared helpers, including `Promise<T>` for asynchronous results.
- Keep types beside their implementation or schema and export only what callers need. Reuse the generated public schema types for database callers. Regenerate them from the same hosted test target after verifying schema changes. See [database.types.ts](../../src/infrastructure/supabase/database.types.ts) and the [migration workflow](../DATA_MODEL.md#migrations-and-version-history).
- Use `type` for unions and aliases, and `interface` for extensible object contracts. Prefer plain data shapes to data-only classes or elaborate generics.
- Represent alternatives with discriminated unions and narrow by their discriminator. Handle every variant; use a `never` check when a switch must remain exhaustive.
- Use optional properties for omitted values and `T | null` for explicit nulls. Preserve provider representations unless a caller needs conversion.
- Use `readonly` and `ReadonlyArray<T>` for inputs callers must not mutate. These checks do not freeze objects at runtime.
- Prefer string literal unions to new enums for serialised states. Use `satisfies` to check an object against a type while retaining its inferred detail.

For example, missing assessment evidence has its own state:

```ts
type TopicEvidence =
  | { status: "unknown" }
  | { status: "assessed"; correctCount: number; questionCount: number };

const missingEvidence = { status: "unknown" } satisfies TopicEvidence;
```

## Runtime boundaries

- Accept untrusted values as `unknown`, including parsed JSON and generated content. Narrow caught errors before reading their properties.
- Derive input types from Zod schemas with `z.infer`; avoid duplicate handwritten types.
- Type annotations, `as`, and `satisfies` do not validate runtime data. Parse at the boundary, then call the responsible backend rules for access, references, and state transitions.
- Do not use `any`, double assertions, non-null assertions, or `@ts-ignore` to hide missing checks. Isolate unavoidable library-typing exceptions with a reason; use `@ts-expect-error` only for a documented, intentional error.
- Validate required environment values before use. Send only authorised, serialisable data across client and JSON boundaries; keep privileged clients server-side.

```ts
import { z } from "zod";

const courseReferenceSchema = z.object({
  course_id: z.uuid(),
  course_version_id: z.uuid(),
});

type CourseReference = z.infer<typeof courseReferenceSchema>;

export function parseCourseReference(input: unknown): CourseReference {
  return courseReferenceSchema.parse(input);
}
```

The backend must also verify course/version membership, eligibility, and access. Map parsing failures through [SYSTEM_DESIGN.md's error contract](../SYSTEM_DESIGN.md#error-responses-and-recovery). Keep its JSON field names.

## References

- [Google TypeScript style guide](https://google.github.io/styleguide/tsguide.html): inference, exports, and readable types.
- [MarkText's TYPESCRIPT.md](https://github.com/marktext/marktext/blob/develop/packages/website/content/docs/dev/TYPESCRIPT.md): project conventions and strict-mode examples.
- [TypeScript narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) and [Zod validation and inference](https://zod.dev/basics).
