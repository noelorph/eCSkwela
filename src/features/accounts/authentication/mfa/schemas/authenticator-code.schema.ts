import { z } from "zod";

export const mfaCodeInput = z.object({ factorId: z.uuid(), code: z.string().regex(/^\d{6}$/) });
export type AuthenticatorCodeInput = z.infer<typeof mfaCodeInput>;
