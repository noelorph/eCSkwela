import "server-only";
import { z } from "zod";
import { isAuthProviderUnavailable, isTerminalAuthSessionError } from "@/src/features/accounts/access/provider-errors";
import { readCurrentAccess, type CurrentAccess, type SignInRequired } from "@/src/features/accounts/access/require-current-access";
import { MAX_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE, passwordResetSchema } from "./password-schema";

const changeSchema = passwordResetSchema.safeExtend({
  currentPassword: z.string().min(1, "Enter your current password.").max(MAX_PASSWORD_LENGTH, "Enter your current password."),
});

export type ChangePasswordResult =
  | { status: "idle" | "saved" | "denied" | "failed" | "unavailable" }
  | SignInRequired
  | { status: "invalid"; fields: Partial<Record<keyof z.infer<typeof changeSchema>, string>> };

export async function changeAccountPassword(input: unknown, client?: CurrentAccess["client"]): Promise<ChangePasswordResult> {
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return { status: "invalid", fields: {
      currentPassword: fieldErrors.currentPassword?.[0],
      password: fieldErrors.password && PASSWORD_LENGTH_MESSAGE,
      confirmation: fieldErrors.confirmation && "Enter the same new password again.",
    } };
  }

  try {
    const current = await readCurrentAccess(client);
    if (current.status === "sign-in-required") return current;
    if (current.status === "denied" && current.reason === "provider-unavailable") return { status: "unavailable" };
    if (current.status !== "granted") return { status: "denied" };
    const { error } = await current.access.client.auth.updateUser({
      current_password: parsed.data.currentPassword,
      password: parsed.data.password,
    });
    if (isAuthProviderUnavailable(error)) return { status: "unavailable" };
    if (isTerminalAuthSessionError(error)) return { status: "sign-in-required", reason: "expired" };
    if (error?.code === "current_password_invalid" || error?.code === "invalid_credentials") return { status: "failed" };
    if (error?.status === 401 || error?.status === 403) return { status: "denied" };
    return { status: error ? "failed" : "saved" };
  } catch (error) {
    return { status: isAuthProviderUnavailable(error) ? "unavailable" : "failed" };
  }
}
