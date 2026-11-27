import "server-only";

export function getAppOrigin(): string | undefined {
  return process.env.APP_ORIGIN;
}

export function getPrivateSupabaseCredentials(): { url: string | undefined; key: string | undefined } {
  return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY };
}

export function getPasswordRecoveryEncryptionKey(): string | undefined {
  return process.env.PASSWORD_RECOVERY_ENCRYPTION_KEY;
}
