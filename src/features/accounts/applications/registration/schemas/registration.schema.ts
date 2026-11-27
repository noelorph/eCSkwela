import { z } from "zod";
import { profileNameSchema } from "@/src/features/accounts/profile/schemas/profile-name.schema";
import { newPasswordSchema } from "@/src/features/accounts/authentication/password/schemas/password.schema";

export const registrationSchema = z.strictObject({
  fullName: profileNameSchema,
  email: z.email().trim().max(254),
  password: newPasswordSchema,
  requestedRole: z.enum(["student", "professor"]),
});
