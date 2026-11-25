import { z } from "zod";
import { profileNameSchema } from "@/src/features/accounts/profile/profile-schema";
import { newPasswordSchema } from "../authentication/password-schema";

export const registrationSchema = z.strictObject({
  fullName: profileNameSchema,
  email: z.email().trim().max(254),
  password: newPasswordSchema,
  requestedRole: z.enum(["student", "professor"]),
});
