import "server-only";
import { z } from "zod";
import { isDatabasePermissionDenied, isProviderUnavailableStatus } from "@/src/features/accounts/access/provider-errors";
import { readCurrentAccess, type AccessResult, type CurrentAccess, type SignInRequired } from "@/src/features/accounts/access/require-current-access";
import { applicationDecisionSchema } from "./application-decision-schema";

const reviewRow = z.object({
  id: z.uuid(),
  full_name: z.string(),
  email: z.email(),
  requested_role: z.enum(["student", "professor"]),
  status: z.enum(["pending", "approved", "rejected"]),
  created_at: z.iso.datetime({ offset: true }),
});
const decisionResult = z.object({
  status: z.enum(["approved", "rejected"]),
  applied: z.boolean(),
});

type ReviewRow = z.infer<typeof reviewRow>;
type ReviewQuery = { applicationId?: string; offset?: number };

export async function readAdministratorAccess(): Promise<AccessResult> {
  const result = await readCurrentAccess();
  return result.status === "granted" && result.access.role !== "admin" ? { status: "denied" } : result;
}

export async function loadReviewApplications(
  access: CurrentAccess,
  { applicationId, offset = 0 }: ReviewQuery = {},
): Promise<ReviewRow[] | null> {
  const { data, error, status } = await access.client.rpc("review_applications", {
    application_id: applicationId,
    page_offset: offset,
  });
  if (error && isDatabasePermissionDenied(error, status)) return null;
  if (error) throw new Error("Could not load applications.");
  return reviewRow.array().parse(data);
}

export async function loadReviewApplication(access: CurrentAccess, applicationId: string): Promise<
  { status: "denied" } | { status: "missing" } |
  { status: "found"; application: ReviewRow; rejectionReason: string | null }
> {
  const applications = await loadReviewApplications(access, { applicationId });
  if (!applications) return { status: "denied" };
  const [application] = applications;
  if (!application) return { status: "missing" };

  let rejectionReason: string | null = null;
  if (application.status === "rejected") {
    const { data, error, status } = await access.client.rpc("review_application_rejection_reason", {
      target_application_id: applicationId,
    });
    if (error && isDatabasePermissionDenied(error, status)) return { status: "denied" };
    if (error) throw new Error("Could not load the recorded rejection reason.");
    rejectionReason = z.string().nullable().parse(data);
  }
  return { status: "found", application, rejectionReason };
}

export async function decideReviewApplication(input: unknown): Promise<
  SignInRequired | { status: "invalid" | "denied" | "failed" | "unavailable" | "unconfirmed" } | ({ status: "decided" } & {
    applicationId: string;
    decision: "approved" | "rejected";
    applied: boolean;
  })
> {
  const parsed = applicationDecisionSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" };

  const current = await readAdministratorAccess();
  if (current.status === "sign-in-required") return current;
  if (current.status === "denied" && current.reason === "provider-unavailable") return { status: "unavailable" };
  if (current.status !== "granted") return { status: "denied" };

  const { data, error, status } = await current.access.client.rpc("review_application_decision", {
    application_id: parsed.data.applicationId,
    decision: parsed.data.decision,
    decision_reason: parsed.data.reason,
  });
  if (error && isDatabasePermissionDenied(error, status)) return { status: "denied" };
  if (error && isProviderUnavailableStatus(status)) return { status: "unconfirmed" };
  if (error) return { status: "failed" };
  const result = decisionResult.safeParse(data);
  if (!result.success) return { status: "failed" };
  return { status: "decided", applicationId: parsed.data.applicationId, decision: result.data.status, applied: result.data.applied };
}
