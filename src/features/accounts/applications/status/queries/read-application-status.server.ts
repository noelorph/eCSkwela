import "server-only";
import {
  readConfirmedIdentity, readSessionAfterEmptyAccess, type SignInRequired,
} from "@/src/features/accounts/access/queries/read-current-access.server";
import { isDatabasePermissionDenied } from "@/src/infrastructure/supabase/provider-errors";
import { createClient } from "@/src/infrastructure/supabase/server";
import { applicationStatusSchema, type ApplicationStatus } from "../schemas/application-status.schema";

type ApplicationStatusResult =
  | SignInRequired
  | { status: "denied" }
  | { status: "provider-unavailable" }
  | { status: "found"; application: ApplicationStatus };

export async function readApplicationStatus(): Promise<ApplicationStatusResult> {
  const client = await createClient();
  const identity = await readConfirmedIdentity(client);
  if (identity.status === "expired") return { status: "sign-in-required", reason: "expired" };
  if (identity.status === "provider-unavailable") return { status: "provider-unavailable" };
  if (identity.status !== "verified") return { status: "denied" };

  const { data, error, status } = await client.rpc("current_application_status").maybeSingle();
  if (error) {
    return isDatabasePermissionDenied(error, status) ? { status: "denied" } : { status: "provider-unavailable" };
  }
  if (data === null) return readSessionAfterEmptyAccess(client);

  const application = applicationStatusSchema.safeParse(data);
  return application.success ? { status: "found", application: application.data } : { status: "denied" };
}
