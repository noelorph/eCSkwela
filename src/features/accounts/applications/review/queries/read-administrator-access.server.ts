import "server-only";
import { readCurrentAccess, type AccessResult } from "@/src/features/accounts/access/queries/read-current-access.server";

export async function readAdministratorAccess(): Promise<AccessResult> {
  const result = await readCurrentAccess();
  return result.status === "granted" && result.access.role !== "admin" ? { status: "denied" } : result;
}
