import "server-only";
import { z } from "zod";
import { isDatabasePermissionDenied, isProviderUnavailableStatus } from "@/src/infrastructure/supabase/provider-errors";
import type { SignInRequired } from "@/src/features/accounts/access/queries/read-current-access.server";
import { readAdministratorAccess } from "../queries/read-administrator-access.server";
import { applicationDecisionSchema } from "../schemas/application-decision.schema";

const decisionResult = z.object({
  status: z.enum(["approved", "rejected"]),
  applied: z.boolean(),
});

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
