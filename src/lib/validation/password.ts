import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 72;
export const PASSWORD_LENGTH_MESSAGE = `Use at least ${MIN_PASSWORD_LENGTH} characters and at most ${MAX_PASSWORD_LENGTH} UTF-8 bytes.`;

const utf8 = new TextEncoder();
export const newPasswordSchema = z.string().max(MAX_PASSWORD_LENGTH).refine(
  (password) => [...password].length >= MIN_PASSWORD_LENGTH && utf8.encode(password).length <= MAX_PASSWORD_LENGTH,
  PASSWORD_LENGTH_MESSAGE,
);

export const recoveryToken = z.string().regex(/^(pkce_)?[0-9a-f]{56}$/i);

export const passwordResetSchema = z.strictObject({
  password: newPasswordSchema,
  confirmation: z.string().min(1).max(MAX_PASSWORD_LENGTH),
}).refine(({ password, confirmation }) => password === confirmation, {
  path: ["confirmation"],
  message: "Passwords must match.",
});
