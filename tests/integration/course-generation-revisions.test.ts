import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import type { Database, Json } from "@/src/infrastructure/supabase/database.types";
import { generationChat, generationReceipt } from "@/src/features/courses/authoring/generation/contract";
import { simulatedDraft } from "@/src/features/courses/authoring/generation/mock";
import { revisionBasis, revisionProposal, revisionQuestionFields } from "@/src/features/courses/authoring/generation/revision-contract";
import { refreshRevisionProposal, simulateRevisionReply } from "@/src/features/courses/authoring/generation/revision-mock";
import { projectRevisionSource, revisionCitations } from "@/src/features/courses/authoring/generation/revision-source";
import { runCourseGeneration } from "../../worker/course-generation";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertIdleGenerationQueues, cleanGenerationFixtures, FIGURE_EXPLANATION, seedGenerationExtraction } from "../support/course-generation-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";

const row = z.object({ id: z.uuid(), draft_revision: z.int().positive() });
const claimsSchema = z.object({
  sub: z.uuid(), session_id: z.uuid(), amr: z.array(z.object({ method: z.string(), timestamp: z.number() })),
});
const contextSchema = z.object({ basis: revisionBasis, fields: revisionQuestionFields, citations: revisionCitations });
const receipt = z.object({
  draft_revision: z.int().positive(), assessment_revisions: z.record(z.uuid(), z.int().positive()),
  saved_proposal_ids: z.array(z.uuid()).optional(),
});

test("FR-COURSE-05/06 and FR-ASSESS-02 protect historical citations and commit confirmed chat revisions with the workspace", async () => {
  await assertIdleGenerationQueues();
  const { origin } = assertHostedTestConfiguration();
  const secret = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  if (!secret?.startsWith("sb_secret_") || secret === process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Use separate isolated worker and fixture credentials.");
  }
  const service = createClient<Database>(origin, secret, { auth: { persistSession: false } });
  await withCourseAuthoringFixtures(async ({ owner, runId, createAccount, createTopic }) => {
    const { client } = owner;
    const draft = row.parse((await client.rpc("create_course_draft", { p_title: `${runId} revisions`, p_format: "text" })).data);
    const claims = claimsSchema.parse((await client.auth.getClaims()).data?.claims);
    const other = await createAccount("other-professor", "professor");
    const otherClaims = claimsSchema.parse((await other.client.auth.getClaims()).data?.claims);
    const operate = (p_operation: Json, p_claims: Json = claims, p_version = draft.id) =>
      service.rpc("course_revision_operation", { p_version, p_claims, p_operation }).retry(false);

    try {
      await createTopic("Logic");
      const extraction = await seedGenerationExtraction(runId, owner.id, draft.id);
      expect((await client.rpc("course_generation_chat", {
        p_version_id: draft.id, p_request_key: randomUUID(), p_revision: 0, p_message: "Multiple choice",
      })).error).toBeNull();
      const figureId = randomUUID();
      const admission = await client.rpc("admit_course_generation", {
        p_version_id: draft.id, p_draft_revision: draft.draft_revision, p_run_id: extraction.run,
        p_review_revision: 0, p_request_key: randomUUID(), p_preference_revision: 1,
        p_corrections: { [extraction.first]: "Confirmed eligibility heading" },
        p_additions: [{ segment_id: extraction.figure, id: figureId, figure_label: "Figure 3", text: FIGURE_EXPLANATION }],
      });
      expect(admission.error).toBeNull();
      const job = generationReceipt.parse(admission.data).job;
      const delivery = await service.rpc("claim_course_generation");
      expect(delivery.data).toMatchObject({ id: job.id });
      await runCourseGeneration(service, delivery.data, new AbortController().signal, (request) => {
        const output = simulatedDraft(request);
        output.lessons[1].source_refs.unshift(extraction.first);
        return output;
      });
      expect((await client.rpc("course_generation_status", { p_version_id: draft.id })).data).toMatchObject({ state: "succeeded" });
      const course = row.parse((await client.from("course_versions").select("id,draft_revision").eq("id", draft.id).single()).data);
      const assessment = row.parse((await client.from("assessment_versions").select("id,draft_revision")
        .eq("course_version_id", draft.id).single()).data);
      const figureQuestion = z.uuid().parse((await client.from("questions").select("id").eq("assessment_version_id", assessment.id)
        .ilike("prompt", "%Figure 3%").single()).data?.id);
      const lessons = (await client.from("lessons").select("id,title,position,body_markdown").eq("course_version_id", draft.id)
        .order("position")).data ?? [];
      expect(lessons).toHaveLength(2);
      const figureLesson = { kind: "lesson" as const, lessonId: lessons[1].id };
      const target = { kind: "question" as const, assessmentId: assessment.id, questionId: figureQuestion };
      expect((await operate({ kind: "context", target }, otherClaims)).error?.code).toBe("42501");
      expect((await client.rpc("course_revision_operation", {
        p_version: draft.id, p_claims: claims, p_operation: { kind: "context", target },
      })).error).toBeTruthy();
      expect((await operate({ kind: "context", target: { ...target, questionId: randomUUID() } })).error?.code).toBe("PT409");
      const secondDraft = row.parse((await client.rpc("create_course_draft", { p_title: `${runId} other`, p_format: "text" })).data);
      expect((await operate({ kind: "context", target }, claims, secondDraft.id)).error?.code).toBe("PT409");
      await seedGenerationExtraction(runId, owner.id, draft.id);
      const sourceContext = await operate({ kind: "context", target: figureLesson });
      expect(sourceContext.error).toBeNull();
      const source = projectRevisionSource(z.object({ citations: revisionCitations }).parse(sourceContext.data).citations);
      expect(source).toMatchObject({ originalFileId: null, reviewRevision: 1, passages: [
        { reference: extraction.first, text: "Confirmed eligibility heading", page_number: 1, corrected: true },
        { reference: `${extraction.figure}/${figureId}`, text: FIGURE_EXPLANATION, page_number: 3, method: "professor" },
      ] });

      const context = contextSchema.parse((await operate({ kind: "context", target })).data);
      const edit = "Shorten the explanation";
      const working = { ...context.basis, target, fields: context.fields };
      const message = simulateRevisionReply(edit, working, projectRevisionSource(context.citations), null);
      if (message.kind !== "proposal") throw new Error(message.text);
      const first = message.proposal;
      const send = {
        kind: "send", requestKey: randomUUID(), fingerprint: randomUUID(), revision: 1,
        target, basis: context.basis, message: edit, reply: `Mock assistant · ${message.text}`, replyKind: message.kind, proposal: first,
      };
      const race = await Promise.all([operate(send), operate({ ...send, requestKey: randomUUID() })]);
      expect(race.map(({ error }) => error?.code ?? "accepted").sort()).toEqual(["PT409", "accepted"]);
      const winner = race[0].error ? race[1] : race[0];
      const chat = generationChat.parse(z.object({ chat: z.unknown() }).parse(winner.data).chat);
      const firstTurn = chat.turns.at(-1);
      expect(firstTurn?.revisionReply?.proposal).toMatchObject({ id: first.id, status: "pending" });
      expect((await operate({ kind: "replay", requestKey: firstTurn?.id, fingerprint: send.fingerprint })).data).toEqual(winner.data);
      expect((await operate({ kind: "replay", requestKey: firstTurn?.id, fingerprint: randomUUID() })).error?.code).toBe("PT409");

      const local = { ...context.fields, explanation: "Unsaved text typed after preview." };
      const refreshed = revisionProposal.parse(refreshRevisionProposal({ ...working, fields: local }, first, projectRevisionSource(context.citations)));
      const refresh = await operate({
        kind: "refresh", requestKey: randomUUID(), fingerprint: randomUUID(), proposalId: first.id,
        target, basis: context.basis, working: local, proposal: refreshed, reply: "Mock assistant · Review the refreshed comparison.",
        replyKind: "proposal",
      });
      expect(refresh).toMatchObject({ error: null, data: { outcome: "refreshed", proposal: { before: local } } });
      const apply = {
        kind: "apply", requestKey: randomUUID(), fingerprint: randomUUID(), proposalId: refreshed.id,
        target, basis: context.basis, working: local,
      };
      expect(await operate(apply)).toMatchObject({ error: null, data: { outcome: "apply", proposal: { status: "pending" } } });
      expect(contextSchema.parse((await operate({ kind: "context", target })).data).fields.explanation).toBe(FIGURE_EXPLANATION);

      const followUp = simulateRevisionReply(edit, { ...working, fields: refreshed.after }, projectRevisionSource(context.citations), refreshed);
      if (followUp.kind !== "proposal") throw new Error(followUp.text);
      const next = { ...send, requestKey: randomUUID(), fingerprint: randomUUID(), revision: chat.revision + 1,
        proposal: followUp.proposal };
      const revisedChat = await operate(next);
      expect(revisedChat).toMatchObject({ error: null, data: { outcome: "send", proposal: { id: followUp.proposal.id } } });
      expect(await operate({ kind: "dismiss", requestKey: randomUUID(), fingerprint: randomUUID(), proposalId: followUp.proposal.id }))
        .toMatchObject({ error: null, data: { outcome: "dismissed", chat: { revision: next.revision + 2 } } });
      expect((await operate({ ...next, requestKey: randomUUID(), revision: next.revision + 1 })).error?.code).toBe("PT409");

      const { data: databaseQuestions } = await client.from("questions").select("id,position,type,prompt").eq("assessment_version_id", assessment.id);
      const questions = await Promise.all((databaseQuestions ?? []).map(async (question) => {
        const questionTarget = { ...target, questionId: question.id };
        const item = contextSchema.parse((await operate({ kind: "context", target: questionTarget })).data);
        return {
          ...question, ...item.fields,
          options: item.fields.options.map((option, position) => ({ ...option, position: position + 1 })),
          lesson_ids: [lessons[question.position - 1].id],
          topic_ids: (await client.from("question_topics").select("topic_id").eq("question_id", question.id)).data?.map(({ topic_id }) => topic_id) ?? [],
          explanation: question.id === figureQuestion ? revisionQuestionFields.parse(refreshed.after).explanation : item.fields.explanation,
        };
      }));
      expect(questions).toHaveLength(2);
      const metadata = { applied_proposal_ids: [refreshed.id] };
      const combined = { p_request_key: randomUUID(), p_workspace: {
        version_id: draft.id, draft_revision: course.draft_revision, format: "text",
        course: { lessons: lessons.map((lesson, index) => ({
          ...lesson, title: index === 0 ? "Unsaved manual lesson title" : lesson.title, required_for_completion: true,
        })), completion_policy: { version: 1, lesson_confirmation: "student" } },
        assessment_revisions: { [assessment.id]: assessment.draft_revision },
        assessments: [{
          id: assessment.id, changes: {
            questions, required_for_completion: true,
            policy: { version: 1, passing_percentage: 75, attempt_limit: "unlimited", feedback: "immediate" },
          },
        }],
        deleted_assessment_ids: [], ...metadata,
      } };
      const rejected = await client.rpc("save_course_workspace", {
        p_request_key: randomUUID(), p_workspace: {
          ...combined.p_workspace,
          assessments: [{ id: assessment.id, changes: {
            ...combined.p_workspace.assessments[0].changes,
            questions: questions.map((question, index) => index === 0
              ? { ...question, lesson_ids: [randomUUID()] } : question),
          } }],
        },
      });
      expect(rejected.error).toBeTruthy();
      expect((await client.from("lessons").select("title").eq("id", lessons[0].id).single()).data?.title).toBe(lessons[0].title);
      const readChat = () => client.rpc("course_generation_chat", { p_version_id: draft.id });
      const appliedProposal = (data: unknown) => generationChat.parse(data).turns
        .find(({ revisionReply }) => revisionReply?.proposal?.id === refreshed.id)?.revisionReply?.proposal;
      expect(appliedProposal((await readChat()).data)).toMatchObject({ status: "superseded" });
      const saved = await client.rpc("save_course_workspace", combined);
      expect(saved.error).toBeNull();
      const confirmed = receipt.parse(saved.data);
      expect(confirmed.saved_proposal_ids).toEqual([refreshed.id]);
      expect(appliedProposal((await readChat()).data)).toMatchObject({ status: "saved" });
      expect((await client.rpc("save_course_workspace", combined)).data).toEqual(saved.data);
      expect((await client.rpc("save_course_workspace", { ...combined, p_request_key: randomUUID() })).error?.code).toBe("PT409");
      expect((await operate({ ...apply, requestKey: randomUUID() })).error?.code).toBe("PT409");
      expect((await client.from("lessons").select("title").eq("id", lessons[0].id).single()).data?.title)
        .toBe("Unsaved manual lesson title");
      expect(contextSchema.parse((await operate({ kind: "context", target })).data).fields.explanation)
        .toBe(revisionQuestionFields.parse(refreshed.after).explanation);

      function publish(current: z.infer<typeof receipt>) {
        return client.rpc("publish_course", {
          p_version_id: draft.id, p_expected_revision: current.draft_revision,
          p_expected_assessment_revisions: current.assessment_revisions,
        });
      }
      async function review(current: z.infer<typeof receipt>) {
        expect((await client.rpc("review_course_draft", {
          p_version_id: draft.id, p_expected_revision: current.draft_revision,
        })).error).toBeNull();
        expect((await client.rpc("review_assessment_draft", {
          p_version_id: assessment.id, p_expected_revision: current.assessment_revisions[assessment.id],
        })).error).toBeNull();
      }
      expect((await publish(confirmed)).error).toBeTruthy();
      await review(confirmed);

      const assessed = receipt.parse((await client.rpc("save_course_workspace", {
        p_request_key: randomUUID(), p_workspace: {
          ...combined.p_workspace, draft_revision: confirmed.draft_revision, course: null,
          assessment_revisions: confirmed.assessment_revisions, applied_proposal_ids: [],
          assessments: [{ id: assessment.id, changes: {
            questions: questions.map((question) => question.id === figureQuestion
              ? { ...question, explanation: "The source confirms the eligibility requirements." } : question),
          } }],
        },
      })).data);
      expect(await client.from("course_versions").select("reviewed_revision").eq("id", draft.id).single()).toMatchObject({
        error: null, data: { reviewed_revision: confirmed.draft_revision },
      });
      expect(await client.from("assessment_versions").select("reviewed_revision").eq("id", assessment.id).single()).toMatchObject({
        error: null, data: { reviewed_revision: null },
      });
      expect((await publish(assessed)).error).toBeTruthy();
      await review(assessed);

      const revised = receipt.parse((await client.rpc("save_course_workspace", {
        p_request_key: randomUUID(), p_workspace: {
          ...combined.p_workspace, draft_revision: assessed.draft_revision, assessment_revisions: assessed.assessment_revisions,
          applied_proposal_ids: [], assessments: [],
          course: {
            lessons: lessons.map((lesson, index) => ({ ...lesson, required_for_completion: true,
              title: index === 0 ? "A newer manual title" : lesson.title })),
          },
        },
      })).data);
      expect(await client.from("course_versions").select("reviewed_revision").eq("id", draft.id).single()).toMatchObject({
        error: null, data: { reviewed_revision: null },
      });
      expect(await client.from("assessment_versions").select("reviewed_revision").eq("id", assessment.id).single()).toMatchObject({
        error: null, data: { reviewed_revision: null },
      });
      expect((await publish(revised)).error).toBeTruthy();
      await review(revised);
      expect((await publish(revised)).error).toBeNull();
      expect((await operate({ kind: "context", target })).error?.code).toBe("42501");

      const newSource = await seedGenerationExtraction(runId, owner.id, secondDraft.id);
      expect((await client.rpc("course_generation_chat", {
        p_version_id: secondDraft.id, p_request_key: randomUUID(), p_revision: 0, p_message: "True/false",
      })).error).toBeNull();
      const secondAdmission = await client.rpc("admit_course_generation", {
        p_version_id: secondDraft.id, p_draft_revision: secondDraft.draft_revision, p_run_id: newSource.run,
        p_review_revision: 0, p_request_key: randomUUID(), p_preference_revision: 1, p_corrections: {}, p_additions: null,
      });
      const secondJob = generationReceipt.parse(secondAdmission.data).job;
      const secondDelivery = await service.rpc("claim_course_generation");
      expect(secondDelivery.data).toMatchObject({ id: secondJob.id });
      await runCourseGeneration(service, secondDelivery.data, new AbortController().signal);
      const afterGeneration = row.parse((await client.from("course_versions").select("id,draft_revision").eq("id", secondDraft.id).single()).data);
      const secondAssessment = row.parse((await client.from("assessment_versions").select("id,draft_revision")
        .eq("course_version_id", secondDraft.id).single()).data);
      expect((await client.rpc("save_course_workspace", { p_request_key: randomUUID(), p_workspace: {
        version_id: secondDraft.id, draft_revision: afterGeneration.draft_revision, format: "text",
        course: { lessons: [] }, assessments: [], deleted_assessment_ids: [secondAssessment.id],
        assessment_revisions: { [secondAssessment.id]: secondAssessment.draft_revision },
      } })).error).toBeNull();
      expect(await client.rpc("course_generation_chat", {
        p_version_id: secondDraft.id, p_request_key: randomUUID(), p_revision: 1, p_message: "Multiple choice",
      })).toMatchObject({ error: null, data: { types: ["multiple_choice"], revision: 2 } });
      expect((await client.auth.signOut()).error).toBeNull();
      expect((await operate({ kind: "context" }, claims, secondDraft.id)).error?.code).toBe("42501");
    } finally {
      await cleanGenerationFixtures(runId, owner.id);
    }
  });
}, 180_000);
