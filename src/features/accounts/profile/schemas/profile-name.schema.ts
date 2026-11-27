import { z } from "zod";

export const profileNameSchema = z.string().trim().min(1, "Enter your full name.")
  .refine((name) => name.length <= 200, "Enter a name with 200 characters or fewer.");
