import "server-only";
import { z } from "zod";
import { isDatabasePermissionDenied } from "@/src/infrastructure/supabase/provider-errors";
import type { CurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";

const reviewRow = z.object({
  id: z.uuid(),
  full_name: z.string(),
  email: z.email(),
  requested_role: z.enum(["student", "professor"]),
  status: z.enum(["pending", "approved", "rejected"]),
  created_at: z.iso.datetime({ offset: true }),
});

export type ReviewApplication = z.infer<typeof reviewRow>;
type ReviewQuery = { applicationId?: string; offset?: number };

export async function loadReviewApplications(
  access: CurrentAccess,
  { applicationId, offset = 0 }: ReviewQuery = {},
): Promise<ReviewApplication[] | null> {
  const { data, error, status } = await access.client.rpc("review_applications", {
    application_id: applicationId,
    page_offset: offset,
  });
  if (error && isDatabasePermissionDenied(error, status)) return null;
  if (error) throw new Error("Could not load applications.");
  return reviewRow.array().parse(data);
}
