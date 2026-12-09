import { createClient } from "@supabase/supabase-js";
import { beforeEach, expect, test, vi } from "vitest";
import { API_PATHS } from "@/src/config/api-paths";
import { GET as getImport } from "@/src/app/api/authoring/jobs/[jobId]/route";
import { GET as getLatestImport } from "@/src/app/api/authoring/jobs/route";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { cancelCourseImport } from "../actions/cancel-course-import";
import { retryCourseImport } from "../actions/retry-course-import";
import { startCourseImport } from "../actions/start-course-import";

vi.mock("server-only", () => ({}));
vi.mock("@/src/features/accounts/access/queries/read-current-access.server", () => ({ readCurrentAccess: vi.fn() }));

const draftId = "464e4d29-2c2a-46b3-bc2c-c165f0947afa";
const courseId = "3d10fc69-40a8-4d85-8ca3-0deee53bd51f";
const fileId = "48e633c1-6687-43d0-942b-17cfb4f68db2";
const jobId = "5dde9c90-97c6-499a-9dd3-26e104705ee3";
const retryJobId = "67e6b161-ee6a-48bb-a6fb-6daca91f1df7";
const runId = "61d7ffcc-52a0-47b5-9f48-81aac84a1eb0";
const requestKey = "4825f89c-85e7-4474-a915-85e55fd8c210";
const professorId = "dadbfbcc-16c8-47c1-8a91-1ca5c3bcc82d";
const fetchDatabase = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchDatabase.mockReset();
  const client = createClient<Database>("https://database.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchDatabase },
  });
  vi.mocked(readCurrentAccess).mockResolvedValue({
    status: "granted",
    access: { client, userId: professorId, email: undefined, role: "professor" },
  });
});

function databaseRequests() {
  return fetchDatabase.mock.calls.map(([input, init]) => ({
    url: new URL(String(input)),
    method: init?.method,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  }));
}

function latestImportRequest(): Request {
  return new Request(`http://localhost${API_PATHS.AUTHORING.LATEST_JOB(draftId)}`);
}

test("NFR-MAINT-03 an exact retry forwards the same request key and prior job", async () => {
  fetchDatabase.mockImplementation(async () => Response.json(retryJobId));
  const input = { draftId, draftRevision: 4, fileId, requestKey, jobId };

  const expected = { status: "accepted", jobId: retryJobId };
  expect(await retryCourseImport(input)).toEqual(expected);
  expect(await retryCourseImport(input)).toEqual(expected);
  const startRequest = ["/rest/v1/rpc/start_extraction", "POST", {
    p_version_id: draftId, p_expected_revision: 4, p_source_file_id: fileId,
    p_request_key: requestKey, p_retry_of_job_id: jobId,
  }];
  expect(databaseRequests().map(({ url, method, body }) => [url.pathname, method, body]))
    .toEqual([startRequest, startRequest]);
});

test("NFR-PERF-03 a full extraction queue returns a retryable admission message", async () => {
  fetchDatabase.mockImplementation(async () => Response.json({ code: "PT429", message: "Extraction queue is full" },
    { status: 429 }));
  const input = { draftId, draftRevision: 4, fileId, requestKey };
  const expected = { status: "error", code: "QUEUE_FULL", message: expect.stringContaining("Try again") };

  expect(await startCourseImport(input)).toMatchObject(expected);
  expect(await retryCourseImport({ ...input, jobId })).toMatchObject(expected);
});

test("NFR-MAINT-03 cancellation and polling return the saved review when extraction already finished", async () => {
  const job = {
    id: jobId, state: "succeeded", failure_code: null, source_file_id: fileId,
    target_version_id: draftId, input_draft_revision: 4, retry_of_job_id: null,
    accepted_at: "2026-11-24T00:00:00Z", finished_at: "2026-11-24T00:00:30Z", extraction_run_id: runId,
  };
  const review = {
    id: runId, job_id: jobId, source_file_id: fileId, extractor_version: "fixture-parser",
    outcome: "succeeded", warnings: [], started_at: "2026-11-24T00:00:01Z",
    finished_at: "2026-11-24T00:00:30Z", review_revision: 0, corrected_text: {},
    original_filename: "Handout.pdf", media_type: "application/pdf", additions: [],
    confirmed_revision: null, confirmed_by: null, confirmed_at: null,
    segments: [{
      id: "00c7327d-d638-440f-9574-a319cc6a608e", position: 1, text: "Imported lesson",
      page_number: 2, slide_number: null, method: "native", warnings: [],
    }],
  };
  fetchDatabase
    .mockResolvedValueOnce(Response.json(job))
    .mockResolvedValueOnce(Response.json(review))
    .mockResolvedValueOnce(Response.json(job))
    .mockResolvedValueOnce(Response.json(review));

  expect(await cancelCourseImport({ jobId })).toMatchObject({
    status: "updated",
    import: { job: { id: jobId, state: "succeeded" }, review: { id: runId, segments: [{ page_number: 2 }] } },
  });
  const response = await getImport(new Request(`http://localhost${API_PATHS.AUTHORING.JOB(jobId)}`), {
    params: Promise.resolve({ jobId }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    job: { id: jobId, state: "succeeded" }, review: { id: runId, segments: [{ page_number: 2 }] },
  });
  expect(databaseRequests().map(({ url, body }) => [url.pathname, body])).toEqual([
    ["/rest/v1/rpc/extraction_job_status", { p_job_id: jobId, p_cancel: true }],
    ["/rest/v1/rpc/review_extraction", { p_run_id: runId }],
    ["/rest/v1/rpc/extraction_job_status", { p_job_id: jobId }],
    ["/rest/v1/rpc/review_extraction", { p_run_id: runId }],
  ]);
});

test("FR-COURSE-03 latest status returns an empty result for an eligible draft with no import", async () => {
  fetchDatabase.mockResolvedValueOnce(Response.json([{ id: draftId, course: { id: courseId } }]));
  fetchDatabase.mockResolvedValueOnce(Response.json(null));

  const response = await getLatestImport(latestImportRequest());
  expect(response.status).toBe(200);
  expect(await response.json()).toBeNull();
  const [draft, job] = databaseRequests();
  expect(draft.url.pathname).toBe("/rest/v1/course_versions");
  expect(draft.url.searchParams.get("course.professor_id")).toBe(`eq.${professorId}`);
  expect(draft.url.searchParams.get("format")).toBe("eq.text");
  expect(draft.url.searchParams.get("published_at")).toBe("is.null");
  expect(job.url.pathname).toBe("/rest/v1/rpc/extraction_job_status");
  expect(job.body).toEqual({ p_version_id: draftId });
});

test.each([
  {
    condition: "the draft is inaccessible", status: 403, code: "PERMISSION_DENIED",
    draftResponse: () => Response.json([]),
  },
  {
    condition: "the provider is unavailable", status: 503, code: "UNAVAILABLE",
    draftResponse: () => Response.json({
      code: "unexpected", message: "Provider diagnostics", details: null, hint: null,
    }, { status: 500 }),
  },
])("NFR-SEC-01 latest status returns $status when $condition", async ({ status, code, draftResponse }) => {
  fetchDatabase.mockResolvedValueOnce(draftResponse());

  const response = await getLatestImport(latestImportRequest());
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toMatchObject({ status: "error", code });
  expect(databaseRequests().map(({ url }) => url.pathname)).toEqual(["/rest/v1/course_versions"]);
});
