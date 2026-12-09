import { createClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import type { Database } from "../../src/infrastructure/supabase/database.types.ts";
import { runCourseGeneration } from "../course-generation.ts";
import { mockLiveResponses } from "./mock-live-responses.ts";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(["valid", "missing citation", "invalid key"] as const)("FR-COURSE-05 validates the live draft before finishing (%s)", async (scenario) => {
  const id = crypto.randomUUID();
  const segmentId = crypto.randomUUID();
  const additionId = crypto.randomUUID();
  const reference = `${segmentId}/${additionId}`;
  const now = new Date().toISOString();
  const claim = {
    id, execution_token: id, kind: "course_draft", dispatch_mode: "live",
    claim_expires_at: new Date(Date.now() + 30_000).toISOString(),
    deadline_at: new Date(Date.now() + 60_000).toISOString(),
    active_deadline_at: new Date(Date.now() + 60_000).toISOString(),
  };
  const source = {
    draft_id: id, draft_revision: 1,
    review: {
      id, job_id: id, source_file_id: id, original_filename: "example.pdf", media_type: "application/pdf",
      extractor_version: "test", outcome: "succeeded", warnings: [], started_at: now, finished_at: now,
      review_revision: 1, corrected_text: {}, confirmed_revision: 1, confirmed_by: id, confirmed_at: now,
      segments: [{ id: segmentId, position: 1, text: "General example", page_number: 3, slide_number: null, method: "native", warnings: [] }],
      additions: [{ id: additionId, segment_id: segmentId, text: "Either a partial or full scholarship qualifies.", figure_label: "Figure 3" }],
    },
  };
  const draft = {
    title: "Scholarship rules", summary: "Study eligibility.",
    lessons: [{ key: "eligibility", title: "Eligibility", body_markdown: "Either a partial or full scholarship qualifies.", source_refs: [reference] }],
    assessment: { title: "Eligibility check", questions: [{
      type: "multiple_choice", prompt: "Which scholarship qualifies?", explanation: "Either a partial or full scholarship qualifies.",
      lesson_keys: ["eligibility"], topic_ids: [id], source_refs: [scenario === "missing citation" ? segmentId : reference],
      correct_key: scenario === "invalid key" ? "invented" : "yes",
      options: [{ key: "yes", text: "Either a partial or full scholarship" }, { key: "no", text: "A full scholarship only" }],
    }] },
  };
  const transport = mockLiveResponses(draft);
  const databaseFetch = vi.fn<typeof fetch>().mockImplementation(async (url) => {
    const operation = String(url).split("/").at(-1);
    if (operation === "prepare_course_generation") {
      return Response.json({ source, types: ["multiple_choice"], topics: [{ id, name: "Eligibility" }] });
    }
    return Response.json(operation === "reserve_course_generation" ? "granted" : true);
  });
  const client = createClient<Database>("https://test.invalid", "test-key", {
    global: { fetch: databaseFetch }, auth: { persistSession: false },
  });
  await runCourseGeneration(client, claim, new AbortController().signal);
  expect(transport).toHaveBeenCalledTimes(2);
  expect(databaseFetch.mock.calls.map(([url]) => String(url).split("/").at(-1))).toEqual([
    "prepare_course_generation", "reserve_course_generation", "settle_live_ai_dispatch", "finish_course_generation",
  ]);
  const finish = JSON.parse(String(databaseFetch.mock.calls.at(-1)?.[1]?.body));
  if (scenario === "valid") expect(finish.p_changes.assessment.questions[0].source_refs).toEqual([reference]);
  else expect(finish).toMatchObject({ p_failure: "incomplete_response" });
});
