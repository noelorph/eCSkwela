import "server-only";
import { z } from "zod";
import { isDatabasePermissionDenied } from "@/src/infrastructure/supabase/provider-errors";
import type { CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { loadReviewApplications, type ReviewApplication } from "./load-review-applications.server";

export async function loadReviewApplication(access: CurrentAccess, applicationId: string): Promise<
  { status: "denied" } | { status: "missing" } |
  { status: "found"; application: ReviewApplication; rejectionReason: string | null }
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
