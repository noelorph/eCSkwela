import { access, watch, writeFile } from "node:fs/promises";
import { join } from "node:path";

const failureDirectory = process.env.ECSKWELA_TEST_FAILURE_DIR;
const testOrigin = "https://hoshihrcjuklyyhacktd.supabase.co";
const testEndpoints = new Map([
  ["POST /auth/v1/logout", "sign-out"],
  ["POST /auth/v1/resend", "resend"],
  ["GET /auth/v1/user", "auth-user"],
  ["PUT /auth/v1/user", "auth-password-update"],
  ["POST /rest/v1/rpc/current_auth_session_is_live", "session-check"],
  ["POST /rest/v1/rpc/read_password_recovery", "recovery-read"],
  ["GET /rest/v1/profiles", "profile-read"],
  ["PATCH /rest/v1/profiles", "profile-save"],
  ["GET /rest/v1/account_applications", "application-read"],
  ["POST /rest/v1/rpc/current_application_status", "application-read"],
  ["POST /rest/v1/rpc/review_applications", "review-queue"],
  ["POST /rest/v1/rpc/review_application_rejection_reason", "review-reason"],
  ["POST /rest/v1/rpc/review_application_decision", "review-decision"],
  ["POST /rest/v1/rpc/sign_in_access_state", "access"],
  ["POST /rest/v1/rpc/current_administrator_factor", "mfa-factor"],
  ["POST /rest/v1/rpc/navigate_assessment_attempt", "assessment-navigation"],
  ["POST /rest/v1/rpc/student_diagnostic_overview", "diagnostic-overview"],
]);
const loadingConditions = new Map([
  ["review-queue", "review-loading"],
  ["profile-read", "profile-loading"],
  ["application-read", "application-loading"],
  ["access", "access-loading"],
]);

async function marked(file) {
  try {
    await access(join(failureDirectory, file));
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function waitForRelease(marker) {
  const changes = watch(failureDirectory, { signal: AbortSignal.timeout(15_000) });
  try {
    while (await marked(marker)) await changes.next();
  } finally {
    await changes.return();
  }
}

if (failureDirectory && process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") === testOrigin) {
  const fetchProvider = globalThis.fetch;
  let loseSignOutVerification = false;
  globalThis.fetch = async (input, options) => {
    const request = input instanceof Request ? input : null;
    const url = URL.parse(request?.url ?? String(input));
    const method = (options?.method ?? request?.method ?? "GET").toUpperCase();
    const endpoint = url?.origin === testOrigin && testEndpoints.get(`${method} ${url.pathname}`);
    if (url?.origin === testOrigin && method === "POST") {
      if (url.pathname === "/auth/v1/token") {
        const grantType = url.searchParams.get("grant_type");
        if (grantType === "refresh_token" && await marked("auth-refresh-rate-limit")) {
          return Response.json({ error_code: "over_request_rate_limit" }, { status: 429 });
        }
        if (grantType === "password" && await marked("auth-password-sign-in")) {
          return Response.json({ message: "Controlled test provider failure" }, { status: 503 });
        }
      }
      if (/^\/auth\/v1\/factors\/[^/]+\/verify$/.test(url.pathname)) {
        if (await marked("mfa-verify")) return Response.json({ message: "Controlled verification failure" }, { status: 503 });
      }
    }
    if (endpoint === "access" && await marked("access-denied")) {
      return Response.json({ code: "42501", message: "Controlled permission denial" }, { status: 403 });
    }
    if (endpoint && await marked(endpoint)) {
      return Response.json({ message: "Controlled test provider failure" }, { status: 503 });
    }
    if (endpoint === "sign-out" && await marked("sign-out-verification")) {
      const response = await fetchProvider(input, options);
      loseSignOutVerification = response.ok;
      return response;
    }
    if (endpoint === "session-check" && loseSignOutVerification) {
      if (await marked("sign-out-verification")) {
        return Response.json({ message: "Controlled test verification failure" }, { status: 503 });
      }
      loseSignOutVerification = false;
    }
    if (endpoint === "review-queue" && await marked("review-empty")) return Response.json([]);
    if (endpoint === "review-queue" && await marked("review-incomplete")) {
      return Response.json([{
        id: "b13eabb8-c4ac-433a-bbbb-7fb310c2536a",
        full_name: "Applicant with incomplete details",
        requested_role: "student",
        status: "pending",
        created_at: "2026-11-19T00:00:00Z",
      }]);
    }
    if (endpoint === "application-read" && await marked("application-missing")) return Response.json([]);
    if (endpoint === "application-read" && await marked("application-invalid")) {
      return Response.json([{
        requested_role: "student",
        status: "approved",
        approved_role: "professor",
        rejection_reason: null,
      }]);
    }
    if (endpoint === "application-read" && await marked("application-decision")) {
      await writeFile(join(failureDirectory, "application-decision-arrived"), "", { mode: 0o600 });
      await waitForRelease("application-decision");
    }
    if (endpoint === "profile-read" && await marked("profile-missing")) return Response.json(null);
    const loading = loadingConditions.get(endpoint);
    if (loading && await marked(loading)) await waitForRelease(loading);
    return fetchProvider(input, options);
  };
}
