import "server-only";
import { z } from "zod";
import { requireCurrentAccess, type CurrentAccess } from "@/src/lib/access/require-current-access";
import { applicationDecisionSchema } from "@/src/lib/validation/application-decision";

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

async function readReviewApplications(
  client: CurrentAccess["client"],
  { applicationId, offset = 0 }: ReviewQuery,
): Promise<ReviewRow[]> {
  const { data, error } = await client.rpc("review_applications", {
    application_id: applicationId,
    page_offset: offset,
  });
  if (error) throw new Error("Could not load applications.");
  return reviewRow.array().parse(data);
}

export async function loadReviewApplications(query: ReviewQuery = {}): Promise<ReviewRow[] | null> {
  const access = await requireCurrentAccess();
  if (access?.role !== "admin") return null;
  return readReviewApplications(access.client, query);
}

export async function loadReviewApplication(applicationId: string): Promise<
  { status: "denied" } | { status: "missing" } |
  { status: "found"; application: ReviewRow; rejectionReason: string | null }
> {
  const access = await requireCurrentAccess();
  if (access?.role !== "admin") return { status: "denied" };

  const [application] = await readReviewApplications(access.client, { applicationId });
  if (!application) return { status: "missing" };

  let rejectionReason: string | null = null;
  if (application.status === "rejected") {
    const { data, error } = await access.client.rpc("review_application_rejection_reason", {
      target_application_id: applicationId,
    });
    if (error) throw new Error("Could not load the recorded rejection reason.");
    rejectionReason = z.string().nullable().parse(data);
  }
  return { status: "found", application, rejectionReason };
}

export async function decideReviewApplication(input: unknown): Promise<
  { status: "invalid" | "denied" | "failed" } | ({ status: "decided" } & {
    applicationId: string;
    decision: "approved" | "rejected";
    applied: boolean;
  })
> {
  const parsed = applicationDecisionSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" };

  const access = await requireCurrentAccess();
  if (access?.role !== "admin") return { status: "denied" };

  const { data, error } = await access.client.rpc("review_application_decision", {
    application_id: parsed.data.applicationId,
    decision: parsed.data.decision,
    decision_reason: parsed.data.reason,
  });
  if (error) return { status: "failed" };
  const result = decisionResult.safeParse(data);
  if (!result.success) return { status: "failed" };
  return { status: "decided", applicationId: parsed.data.applicationId, decision: result.data.status, applied: result.data.applied };
}
