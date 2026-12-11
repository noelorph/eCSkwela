import {
  AuthApiError, AuthInvalidJwtError, AuthRetryableFetchError, AuthSessionMissingError, AuthUnknownError,
} from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { API_PATHS } from "@/src/config/api-paths";
import { saveCourseDraft } from "@/src/features/courses/authoring/actions/save-course-draft";
import { cancelCourseImport } from "@/src/features/courses/imports/actions/cancel-course-import";
import { confirmCourseImport } from "@/src/features/courses/imports/actions/confirm-course-import";
import { retryCourseImport } from "@/src/features/courses/imports/actions/retry-course-import";
import { saveCourseImportCorrections } from "@/src/features/courses/imports/actions/save-course-import-corrections";
import { startCourseImport } from "@/src/features/courses/imports/actions/start-course-import";
import { GET as readJob } from "@/src/app/api/authoring/jobs/[jobId]/route";
import { GET as readLatestJob } from "@/src/app/api/authoring/jobs/route";
import { GET as downloadOriginal } from "@/src/app/api/files/[fileId]/route";
import { POST as uploadOriginal } from "@/src/app/api/files/uploads/[draftId]/route";
import { POST as uploadMedia } from "@/src/app/api/files/uploads/[draftId]/media/route";

const { createClient, createPrivilegedClient, hasAuthSessionCookie } = vi.hoisted(() => ({
  createClient: vi.fn(),
  createPrivilegedClient: vi.fn(),
  hasAuthSessionCookie: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient, hasAuthSessionCookie }));
vi.mock("@/src/infrastructure/supabase/privileged", () => ({ createPrivilegedClient }));

const getUser = vi.fn();
const getClaims = vi.fn();
const rpc = vi.fn();
const from = vi.fn();
const origin = "http://localhost";
const providerDetail = "fixture provider diagnostics";
const unreadableAuthResponse = new AuthUnknownError(providerDetail, new SyntaxError(providerDetail));
const user = { id: crypto.randomUUID(), email_confirmed_at: "2026-11-22T00:00:00Z" };
const draftId = crypto.randomUUID();
const fileId = crypto.randomUUID();
const jobId = crypto.randomUUID();
const startInput = { draftId, draftRevision: 1, fileId, requestKey: crypto.randomUUID() };
const reviewInput = { runId: crypto.randomUUID(), draftRevision: 1, reviewRevision: 0 };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_ORIGIN", origin);
  getUser.mockResolvedValue({ data: { user }, error: null });
  createClient.mockResolvedValue({ auth: { getUser, getClaims }, rpc, from });
  hasAuthSessionCookie.mockResolvedValue(false);
});

afterEach(() => vi.unstubAllEnvs());

test.each([
  { name: "Auth transport failure", authError: new AuthRetryableFetchError(providerDetail, 0), status: 503, code: "UNAVAILABLE" },
  { name: "an unreadable Auth response", authError: unreadableAuthResponse, status: 503, code: "UNAVAILABLE" },
  { name: "current access query failure", queryFailure: true, status: 503, code: "UNAVAILABLE" },
  { name: "missing session", authError: new AuthSessionMissingError(), status: 401, code: "AUTHENTICATION_REQUIRED" },
  { name: "a rejected JWT", authError: new AuthApiError(providerDetail, 401, "bad_jwt"), status: 401, code: "AUTHENTICATION_REQUIRED" },
  { name: "expired session", authError: new AuthApiError(providerDetail, 403, "session_expired"), status: 401, code: "AUTHENTICATION_REQUIRED" },
  { name: "wrong role", status: 403, code: "PERMISSION_DENIED" },
])("NFR-SEC-01 handles $name before course and document work", async ({ authError, queryFailure, status, code }) => {
  if (authError) {
    getUser.mockResolvedValue({ data: { user: null }, error: authError });
  } else if (queryFailure) {
    rpc.mockResolvedValue({ data: null, error: { message: providerDetail }, status: 503 });
  } else {
    rpc.mockResolvedValue({ data: "student", error: null, status: 200 });
  }

  const form = new FormData();
  form.set("version_id", draftId);
  form.set("draft_revision", "1");
  form.set("title", "Updated draft title");
  const actions = {
    saveCourse: saveCourseDraft({ status: "idle" }, form),
    startImport: startCourseImport(startInput),
    cancelImport: cancelCourseImport({ jobId }),
    retryImport: retryCourseImport({ ...startInput, jobId }),
    saveCorrections: saveCourseImportCorrections({ ...reviewInput, corrections: {} }),
    confirmReview: confirmCourseImport(reviewInput),
  };
  const routes = {
    job: readJob(new Request(`${origin}${API_PATHS.AUTHORING.JOB(jobId)}`), { params: Promise.resolve({ jobId }) }),
    latestJob: readLatestJob(new Request(`${origin}${API_PATHS.AUTHORING.LATEST_JOB(draftId)}`)),
    original: downloadOriginal(new Request(`${origin}${API_PATHS.FILES.DOWNLOAD(fileId)}`), { params: Promise.resolve({ fileId }) }),
    upload: uploadOriginal(new Request(`${origin}${API_PATHS.FILES.UPLOAD_DOCUMENT(draftId)}`, {
      method: "POST",
      headers: { origin, "content-type": "application/pdf", "x-file-name": "session-test.pdf" },
      body: "fixture bytes",
    }), { params: Promise.resolve({ draftId }) }),
  };

  const expectedError = { status: "error", code, message: expect.any(String), request_id: expect.any(String) };
  for (const [name, action] of Object.entries(actions)) {
    const result = await action;
    expect(result, name).toMatchObject(expectedError);
    expect(JSON.stringify(result), name).not.toContain(providerDetail);
  }
  for (const [name, route] of Object.entries(routes)) {
    const response = await route;
    expect(response.status, name).toBe(status);
    expect(response.headers.get("cache-control"), name).toBe("private, no-store");
    const result: unknown = await response.json();
    expect(result, name).toMatchObject(expectedError);
    expect(JSON.stringify(result), name).not.toContain(providerDetail);
  }

  const operations = Object.keys(actions).length + Object.keys(routes).length;
  expect(getUser).toHaveBeenCalledTimes(operations);
  expect(rpc.mock.calls).toEqual(authError ? [] : Array.from({ length: operations }, () => ["sign_in_access_state"]));
  expect(getClaims).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
  expect(createPrivilegedClient).not.toHaveBeenCalled();
});

describe.each([
  { name: "document upload", route: uploadOriginal, buildPath: API_PATHS.FILES.UPLOAD_DOCUMENT, filename: "session-test.pdf", mediaType: "application/pdf" },
  { name: "lesson media upload", route: uploadMedia, buildPath: API_PATHS.FILES.UPLOAD_MEDIA, filename: "session-test.vtt", mediaType: "text/vtt" },
])("$name", ({ route, buildPath, filename, mediaType }) => {
  test.each([
    { name: "a claims transport failure", error: new AuthRetryableFetchError(providerDetail, 0), status: 503, code: "UNAVAILABLE" },
    { name: "a claims rate limit", error: new AuthApiError(providerDetail, 429, "over_request_rate_limit"), status: 503, code: "UNAVAILABLE" },
    { name: "a claims service failure", error: new AuthApiError(providerDetail, 500, "unexpected_failure"), status: 503, code: "UNAVAILABLE" },
    { name: "an unreadable claims response", error: unreadableAuthResponse, status: 503, code: "UNAVAILABLE" },
    { name: "invalid claims", error: new AuthInvalidJwtError(providerDetail), status: 401, code: "AUTHENTICATION_REQUIRED" },
    { name: "missing claims", status: 401, code: "AUTHENTICATION_REQUIRED" },
    { name: "a different subject", claims: { sub: crypto.randomUUID(), session_id: crypto.randomUUID() }, status: 401, code: "AUTHENTICATION_REQUIRED" },
  ])("NFR-SEC-01 handles $name before reading the upload", async ({ error, claims, status, code }) => {
    rpc.mockResolvedValue({ data: "professor", error: null, status: 200 });
    const draftQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: draftId }, error: null }),
    };
    from.mockReturnValue(draftQuery);
    getClaims.mockResolvedValue({ data: claims ? { claims } : null, error: error ?? null });

    const request = new Request(`${origin}${buildPath(draftId)}`, {
      method: "POST",
      headers: { origin, "content-type": mediaType, "x-file-name": filename },
      body: "fixture bytes",
    });
    const response = await route(request, { params: Promise.resolve({ draftId }) });
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const result: unknown = await response.json();
    expect(result).toMatchObject({ status: "error", code, message: expect.any(String), request_id: expect.any(String) });
    expect(JSON.stringify(result)).not.toContain(providerDetail);
    expect(request.bodyUsed).toBe(false);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("sign_in_access_state");
    expect(from).toHaveBeenCalledExactlyOnceWith("course_versions");
    expect(draftQuery.maybeSingle).toHaveBeenCalledTimes(1);
    expect(getClaims).toHaveBeenCalledTimes(1);
    expect(createPrivilegedClient).not.toHaveBeenCalled();
  });
});
