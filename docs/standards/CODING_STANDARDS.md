# Coding standards

Apply these standards to new and changed code. See [TYPESCRIPT.md](TYPESCRIPT.md) for language rules, [TESTING.md](TESTING.md) for checks, and [GIT_WORKFLOW.md](GIT_WORKFLOW.md) for review.

## Before editing

- Read [AGENTS.md](../../AGENTS.md), the affected requirements, and the relevant context owner: [ARCHITECTURE.md](../../ARCHITECTURE.md), [SYSTEM_DESIGN.md](../SYSTEM_DESIGN.md), [DATA_MODEL.md](../DATA_MODEL.md), or [TECH_STACK.md](../TECH_STACK.md).
- Follow accepted [ADRs](../../ARCHITECTURE.md#architectural-decision-records). Technical context files resolve the original open technology questions; acceptance alone does not prove implementation.
- Before writing Next.js code, read the relevant installed guide under `node_modules/next/dist/docs/`, as AGENTS.md requires. Heed deprecations.
- Find all callers of a changed contract and update affected tests, fixtures, exports, and configuration.
- Reuse existing code and installed dependencies. Ask before adding tools, dependencies, paid services, or configuration outside the authorised scope.

## Names and style

| Item | Convention and example |
| --- | --- |
| Variables, functions, hooks | `camelCase`: `courseVersion`, `gradeAttempt`, `useJobStatus`. |
| Booleans | State a clear condition: `isPublished`, `hasCompletedDiagnostic`, `canEdit`. |
| Components, types, interfaces | `PascalCase`: `CourseCard`, `AssessmentResult`. No `I` prefix for interfaces. |
| Shared fixed constants | `UPPER_SNAKE_CASE` for limits and configuration; local `const` bindings stay camelCase. |
| Files and folders | `kebab-case`: `course-card.tsx`, `grade-attempt.ts`. Preserve framework filenames: `page.tsx`, `layout.tsx`, `route.ts`, `proxy.ts`. |

- Follow [eslint.config.mjs](../../eslint.config.mjs) and existing style: two spaces, double quotes, semicolons, trailing commas. No formatter is configured; avoid unrelated reformatting.
- Preserve [database naming](../DATA_MODEL.md#database-conventions-and-standards) and SYSTEM_DESIGN.md's JSON contracts. Map representations only when needed.
- Use project terms such as specialisation, diagnostic, and enrollment consistently. Name responsibilities specifically; avoid catch-all `data`, `manager`, and `utils` names.

## Modules and control flow

- Use the [source layout](../../ARCHITECTURE.md#source-layout) to choose a feature by the workflow it owns. Keep its actions, server reads, validation, UI and unit tests together. Routes can compose several features. Keep reusable visual primitives in `src/components/ui`.

- Keep routes and UI focused on orchestration. Web callers and the worker use the same [business-rule owner](../../ARCHITECTURE.md#major-components-and-rule-ownership).
- Keep helpers and schemas near their owner. Share code for actual callers; avoid empty layers and speculative wrappers.
- Give functions one clear purpose. Prefer guard clauses to deep nesting or compressed expressions. Name policy values and units; use the owning context file's values.
- Separate rule evaluation from database, network, and file effects where practical. Await required work; send lengthy processing to the approved worker.
- Check returned service errors and thrown exceptions. Follow the [error contract](../SYSTEM_DESIGN.md#error-responses-and-recovery), preserve framework control flow, and retain recovery information. Never report uncertain writes or paid calls as success.
- Comment why a decision is unusual; remove dead code and stale comments. Document temporary limits as `shortcut: <limit>, <when to upgrade>` without weakening requirements.

## Access, records, and interface behaviour

- Apply the [protected-operation boundary](../SYSTEM_DESIGN.md#protected-operation-boundary) at every entry point. UI visibility and session refresh do not authorise operations. Exclude privileged modules from browser imports.
- Select permitted response and writable fields explicitly. Protect logs, errors, and AI context under NFR-SEC-02 through NFR-SEC-04.
- Preserve [atomic writes](../SYSTEM_DESIGN.md#atomic-writes-and-safe-repeats), version guards, and [retention rules](../DATA_MODEL.md#deletion-and-retention-during-the-prototype) during refactoring.
- Use semantic controls, accessible names, and clear loading, error, and recovery states. Follow NFR-UX-01 and NFR-UX-02 for complete journeys and equivalent path lists.

## Maintainability and completion

The [maintainability and code readability requirements](../REQUIREMENTS.md#maintainability-and-code-readability) govern review:

- NFR-MAINT-01: Can a maintainer find each rule owner, trace versions, and reproduce setup?
- NFR-MAINT-02: Do TESTING.md's relevant checks establish the affected critical behaviour?
- NFR-MAINT-03: Do failure and repeat cases preserve saved work and learning records?

Update the owning documentation when behaviour changes. Report checks actually run and unresolved defects.

## References

- [Microsoft TypeScript contributor guidelines](https://github.com/microsoft/TypeScript/wiki/Coding-guidelines): names and limited exports; its compiler-specific rules are not adopted wholesale.
- [Google code review guidance](https://google.github.io/eng-practices/review/reviewer/looking-for.html): design, complexity, correctness, and readable changes.
