import { z } from "zod";
import { profileNameSchema } from "./profile";
import { newPasswordSchema } from "./password";

export const registrationSchema = z.strictObject({
  fullName: profileNameSchema,
  email: z.email().trim().max(254),
  password: newPasswordSchema,
  requestedRole: z.enum(["student", "professor"]),
});
