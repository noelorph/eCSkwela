---
name: feature-ready
description: Interview for an eCSkwela feature, resolve applicable open decisions, and produce a confirmed feature spec and implementation plan.
---

# Feature readiness

Turn a feature request into a handoff an implementing agent can follow without inventing product decisions. Apply before a new feature spec, implementation plan, or new product behaviour. Routine fixes restoring approved behaviour do not need a new interview.

This skill conducts its own interview; it does not depend on `grilling` or a Skill tool. It prepares the handoff. Implement only when the user's request also authorises implementation.

## Ground the interview

Locate the repository root from the applicable AGENTS.md. Read its four required standards, GOALS.md, the entire current OPEN_ITEMS.md, and the affected requirements. Read relevant sections of the owning architecture, system-design, data-model, stack, and ADR documents. Resolve repository paths from that root.

Inspect the actual implementation, callers, tests, fixtures, configuration, and exports affected by the request. Distinguish existing code from approved design and work still pending. Before proposing Next.js code, read the relevant installed guides as AGENTS.md requires. Use relevant domain skills when needed.

Extract what is already settled from these sources and the conversation. Do not ask the user to repeat it or reopen approved choices. Research technical facts through code, installed documentation, or current primary sources before treating them as questions for the user. Investigate apparent contradictions; ask when they require a product or authority decision.

If the requested feature is unspecified, ask for the user outcome and affected role first. Propose the smallest complete scope and identify the requirement IDs it serves. Do not silently reduce a requested feature to a scaffold to bypass its blockers.

## Apply OPEN_ITEMS.md to this feature

Scan all entries, including conditional and deferred ones, for direct and transitive dependencies. Do not maintain a copied feature-to-ID mapping. For each applicable entry, retain its ID, class, status, responsible role, owning section, and exact `Must precede` boundary. Explain why it affects this scope.

Use a compact dependency table in the interview summary:

| Item | Dependency and milestone | Disposition for this scope | Answer or evidence; responsible role |
| --- | --- | --- | --- |

Distinguish these dispositions; they are feature-level assessments, not replacements for the register's status vocabulary:

- **Blocking decision:** An unanswered choice can change the scoped behaviour, contracts, security, data preservation, cost, or acceptance criteria. Resolve it with the appropriate decision-maker before creating the spec or implementation plan. An agent recommendation is not an answer.
- **Later prerequisite:** Content, a human activity, or verification is still missing, but cannot change the agreed implementation scope's behaviour. State the evidence for that independence and the exact publication, live-use, or acceptance milestone that remains blocked. Unknown independence is a blocker. Never substitute invented professor policy values, reviews, or research results.
- **Implementation task:** Approved design still needs implementation or setup. Put it in the plan, in dependency order. It need not already exist to plan the feature; it must exist before a dependent execution step runs.
- **Satisfied for this scope:** Link the confirmed decision or actual evidence. Approved design can satisfy a design question; it cannot establish implemented or verified behaviour.

Briefly explain exclusions that could reasonably look applicable. Conditional items apply when their trigger occurs; deferred work stays outside scope unless separately authorised. Unrelated entries do not block this feature.

Missing reviewed content or live-service evidence permits a limited scope only when it cannot change that scope's behaviour and the user agrees to the limitation. Label fixtures and mocks, and preserve the later publication and acceptance gates. For example, reviewed course values may remain absent for a generic policy-driven component with a settled contract; publishing or validating a real course still requires those values.

Track newly discovered unresolved dependencies in OPEN_ITEMS.md under a new stable ID. Keep outstanding-work status there and detailed approved definitions in their owning document. Record confirmed resolutions and their references without deleting or renumbering existing entries. Preserve unrelated statuses and never mark implementation or verification complete from an interview answer. If the register and owning definition disagree, reconcile them before declaring readiness.

## Interview until consequential ambiguity is resolved

Ask one focused question at a time and follow up based on the answer. Use an available user-input tool; otherwise ask in conversation. Wait for an actual answer when it is required. Silence, a preselected option, "later", and "you decide" do not answer a decision reserved for another authority. Let the user delegate ordinary implementation choices; record the resulting recommendation and rationale.

For each question, explain why it matters and, when useful, give a recommendation with the practical tradeoff. Challenge vague answers with a concrete example or boundary case. Be direct and constructive. There is no fixed question count: skip settled topics, pursue unresolved consequences, and stop when the necessary decisions are clear.

Cover the applicable parts of the feature:

- User problem, roles, intended outcome, scope, exclusions, and how success will be observed.
- Main journey, prerequisites, permissions, loading/empty/error states, recovery, accessibility, and mobile behaviour.
- Business rules and boundary values, sources of truth, data/version changes, history preservation, stale state, repeated requests, and concurrency.
- Integration contracts, failure handling, dependencies, environments, service costs, and limits.
- Requirement-linked acceptance examples, meaningful failure cases, available test tooling, human evidence, and demonstration constraints.

Do not turn this coverage into a questionnaire the user must answer from scratch. Resolve technical details autonomously where approved constraints and evidence suffice; reserve questions for consequential uncertainty.

## Confirm before creating the spec and plan

While blockers remain, produce only interview notes and a blocker summary, not a feature spec or implementation plan, even under a draft label. Continue independent investigation and ask the next answerable question. Identify the responsible role and required input when the user cannot resolve a blocker.

When all scoped decisions are answered, show a concise summary of the proposed scope, exclusions, settled decisions and their sources, acceptance examples, applicable open-item dispositions, and any later gates. Explicitly ask the user to confirm that scope and those decisions before creating the spec and implementation plan. This confirmation is required by the user's chosen workflow; when waiting, cite this section and explain that requirement. An earlier answer to an individual question does not confirm the whole summary. Reuse an explicit confirmation already given for the same complete, unchanged summary.

If confirmation changes the scope or decisions, revisit affected dependencies and confirm the changed summary. Do not start feature implementation while confirmation or a blocking answer remains outstanding.

## Write the implementation handoff

After confirmation, follow an existing feature-document convention if there is one. Otherwise save one `docs/features/<feature-slug>.md` containing the spec and implementation plan. Create only the requested feature's file. Preserve these contents without padding small features with empty sections:

- **Context and decisions:** User outcome, roles, scope and exclusions, requirement IDs, source links, the confirmed summary, and the user's actual confirmation with its date. Separate approved rules, researched facts, and recommendations.
- **Feature spec:** Observable behaviour and journeys, permissions, inputs/outputs, business rules, relevant UI states, failure/recovery behaviour, accessibility, and data/history effects. Include concrete acceptance examples and boundaries tied to requirement IDs.
- **Dependency assessment:** The open-item table with resolution references, remaining prerequisites, responsible roles, and blocked milestones. Link OPEN_ITEMS.md for current outstanding status instead of creating another outstanding-work register.
- **Implementation plan:** Ordered, verifiable steps with concrete existing or proposed paths, rule owners, affected callers, tests, fixtures, config, exports, migrations, and integration contracts. Identify proposed paths as new. Reuse existing patterns and the approved stack. Include required setup before dependent steps, safe migration/repeat behaviour, and recovery or rollback where relevant. Do not add unrequested abstractions or dependencies.
- **Validation and handoff:** Exact available commands, needed test cases and fixtures, environment/target guards, expected observable results, and separate live/human evidence gates. Treat unavailable tooling as setup work or an explicit blocked check, never a passing result. Include a reproducible smoke/demo flow and material limitations.

Update an owning definition only for a confirmed change it owns; use an ADR when the repository's decision-change rules require one. Keep the handoff focused on this feature and link canonical definitions rather than copying whole documents. Plans describe intended work; report no checks as run unless they actually ran.

Before labelling the handoff **Ready for implementation**, verify:

- The user confirmed the scope and decisions; no unresolved product assumption or TBD affects the scoped behaviour.
- Every applicable open item has a reasoned disposition and source; any later prerequisite is independent of that behaviour.
- The spec, plan, owning definitions, and register agree. Acceptance cases cover the affected critical behaviour and the plan names how to verify them.
- An agent can find the implementation entry points and execute the first eligible step without making another product decision. Later steps have explicit prerequisites and stop boundaries.

Readiness means ready to implement the stated scope. It does not mean implemented, published, accepted, or educationally validated.

On resume, re-read the current register and affected sources, compare them with the handoff, and reopen only decisions affected by changes. Reuse still-valid answers and confirmation. If implementation reveals a consequential unknown, stop the affected work, record it in OPEN_ITEMS.md, and return to the interview before changing the agreed behaviour.

## Engineering basis

These sources inform the workflow; the interview and confirmation gates are the user's project choices:

- [OpenAI skills documentation](https://learn.chatgpt.com/docs/build-skills): reusable workflows can be instruction-only and repository-scoped; use a concise, specific description.
- [Ryan Lopopolo, Harness engineering](https://openai.com/index/harness-engineering/): keep repository knowledge authoritative and AGENTS.md a short map to it.
- [Eric Provencher, Rethinking skills and prompts](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra): use focused skill guidance and avoid elaborate recipes and irrelevant context.
- [Aaron Friel, Using PLANS.md](https://developers.openai.com/cookbook/articles/codex_exec_plans): make plans understandable to a new agent and validate observable behaviour. The recipe is archived; use its planning principles, not its historical model or API recommendations.
