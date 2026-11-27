import { z } from "zod";
import { MAX_PASSWORD_LENGTH, passwordResetSchema } from "./password.schema";

export const changePasswordSchema = passwordResetSchema.safeExtend({
  currentPassword: z.string().min(1, "Enter your current password.").max(MAX_PASSWORD_LENGTH, "Enter your current password."),
});
