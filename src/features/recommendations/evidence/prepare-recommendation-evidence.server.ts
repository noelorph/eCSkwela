import "server-only";
import { z } from "zod";
import { readCurrentAccess, type SignInRequired } from "@/src/features/accounts/access/queries/read-current-access.server";
import { createPrivilegedClient } from "@/src/infrastructure/supabase/privileged";
import { isAuthProviderUnavailable } from "@/src/infrastructure/supabase/provider-errors";
import { evidenceSnapshotSchema } from "./evidence-snapshot.server";

const sessionClaims = z.object({ sub: z.uuid(), session_id: z.uuid() });

const readResult = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("access_denied") }),
  z.strictObject({ status: z.literal("diagnostic_required") }),
  z.strictObject({ status: z.literal("session_expired") }),
  z.strictObject({ status: z.literal("ready"), snapshot: evidenceSnapshotSchema }),
]);

export type RecommendationEvidenceResult =
  | Exclude<z.infer<typeof readResult>, { status: "session_expired" }>
  | SignInRequired
  | { status: "unavailable" };

/** Internal evidence for one request. Entry refs are local to the snapshot. Source IDs stay on the server. */
export async function prepareRecommendationEvidence(): Promise<RecommendationEvidenceResult> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "sign-in-required") return current;
    if (current.status === "denied" && current.reason === "provider-unavailable") return { status: "unavailable" };
    if (current.status !== "granted" || current.access.role !== "student") return { status: "access_denied" };

    const claims = await current.access.client.auth.getClaims();
    if (isAuthProviderUnavailable(claims.error)) return { status: "unavailable" };
    const session = sessionClaims.safeParse(claims.data?.claims);
    if (claims.error || !session.success || session.data.sub !== current.access.userId) {
      return { status: "sign-in-required", reason: "expired" };
    }

    const { data, error } = await createPrivilegedClient().rpc("read_recommendation_evidence", {
      p_student_id: session.data.sub,
      p_session_id: session.data.session_id,
    });
    if (error) return { status: "unavailable" };
    const result = readResult.safeParse(data);
    if (!result.success) return { status: "unavailable" };
    if (result.data.status === "session_expired") return { status: "sign-in-required", reason: "unavailable" };
    return result.data;
  } catch {
    return { status: "unavailable" };
  }
}
