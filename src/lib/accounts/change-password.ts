import "server-only";
import { z } from "zod";
import { requireCurrentAccess, type CurrentAccess } from "@/src/lib/access/require-current-access";
import { MAX_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE, passwordResetSchema } from "@/src/lib/validation/password";

const changeSchema = passwordResetSchema.safeExtend({
  currentPassword: z.string().min(1, "Enter your current password.").max(MAX_PASSWORD_LENGTH, "Enter your current password."),
});

export type ChangePasswordResult =
  | { status: "idle" | "saved" | "denied" | "failed" }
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
    const access = await requireCurrentAccess(client);
    if (!access) return { status: "denied" };
    const { error } = await access.client.auth.updateUser({
      current_password: parsed.data.currentPassword,
      password: parsed.data.password,
    });
    return { status: error ? "failed" : "saved" };
  } catch {
    return { status: "failed" };
  }
}
