import { z } from "zod";

export const passwordResetEmailSchema = z.string().trim().pipe(z.email().max(254));
