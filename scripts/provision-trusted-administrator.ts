import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../src/infrastructure/supabase/database.types";

const setupSchema = z.strictObject({
  "project-ref": z.string().regex(/^[a-z0-9]{20}$/),
  "user-id": z.uuid(),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  "setup-reference": z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/),
  "step-up-factor-id": z.uuid().optional(),
  confirm: z.string().optional(),
});

const authorizationSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("assigned") }),
  z.object({ status: z.literal("eligible"), authorization_id: z.uuid() }),
]);

type SetupResult =
  | { status: "denied" }
  | { status: "dry-run"; projectRef: string; userId: string; email: string; reference: string }
  | { status: "assignment-confirmed" };

type CodePrompt = { secret: string } | { existingFactorId: string };

async function readAuthenticatorCode(prompt: CodePrompt): Promise<string> {
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    if ("secret" in prompt) {
      process.stderr.write(`Add this setup key to the administrator's authenticator app: ${prompt.secret}\n`);
    } else {
      process.stderr.write(`Verify existing authenticator ${prompt.existingFactorId} to allow a fresh enrollment.\n`);
    }
    return (await terminal.question("Enter the six-digit authenticator code: ")).trim();
  } finally {
    terminal.close();
  }
}

export async function provisionTrustedAdministrator(
  args: string[],
  readCode = readAuthenticatorCode,
): Promise<SetupResult> {
  const denied = { status: "denied" } as const;
  let values: unknown;
  try {
    const parsed = parseArgs({
      args,
      strict: true,
      allowPositionals: false,
      tokens: true,
      options: {
        "project-ref": { type: "string" },
        "user-id": { type: "string" },
        email: { type: "string" },
        "setup-reference": { type: "string" },
        "step-up-factor-id": { type: "string" },
        confirm: { type: "string" },
      },
    });
    const options = parsed.tokens.flatMap((token) => token.kind === "option" ? [token.name] : []);
    if (new Set(options).size !== options.length) return denied;
    values = parsed.values;
  } catch {
    return denied;
  }

  const checked = setupSchema.safeParse(values);
  if (!checked.success) return denied;
  const {
    "project-ref": projectRef,
    "user-id": userId,
    email,
    "setup-reference": reference,
    "step-up-factor-id": stepUpFactorId,
    confirm,
  } = checked.data;
  const expectedUrl = `https://${projectRef}.supabase.co`;
  const configuredUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (configuredUrl !== expectedUrl && configuredUrl !== `${expectedUrl}/`) return denied;
  if (confirm !== undefined && confirm !== `ASSIGN ADMIN ${projectRef} ${email}`) return denied;

  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return denied;

  try {
    const client = createClient<Database>(expectedUrl, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const identity = await client.auth.admin.getUserById(userId);
    if (identity.error || identity.data.user?.id !== userId || !identity.data.user.email_confirmed_at
      || identity.data.user.email?.toLowerCase() !== email) return denied;

    if (confirm === undefined) return { status: "dry-run", projectRef, userId, email, reference };

    const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const operatorToken = process.env.SUPABASE_PROVISIONING_OPERATOR_TOKEN;
    if (!publishableKey || !operatorToken) return denied;

    const operator = createClient<Database>(expectedUrl, publishableKey, { accessToken: async () => operatorToken });
    const authorization = await operator.rpc("authorize_administrator_setup", {
      target_id: userId, assignment_reason: reference,
    });
    const checkedAuthorization = authorizationSchema.safeParse(authorization.data);
    if (authorization.error || !checkedAuthorization.success) return denied;
    if (checkedAuthorization.data.status === "assigned") return { status: "assignment-confirmed" };
    const authorizationId = checkedAuthorization.data.authorization_id;
    if (readCode === readAuthenticatorCode && (!process.stdin.isTTY || !process.stderr.isTTY)) {
      return denied;
    }

    // Keep the enrollment session and the exact factor it creates in the owner process.
    const link = await client.auth.admin.generateLink({ type: "magiclink", email });
    if (link.error || link.data.user.id !== userId) return denied;
    const setup = createClient(expectedUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const login = await setup.auth.verifyOtp({ type: "email", token_hash: link.data.properties.hashed_token });
    if (login.error || !login.data.session || login.data.user?.id !== userId) return denied;

    try {
      const factors = await setup.auth.mfa.listFactors();
      if (factors.error) return denied;
      const existing = stepUpFactorId
        ? factors.data.totp.find(({ id }) => id === stepUpFactorId)
        : factors.data.totp.length === 1 ? factors.data.totp[0] : undefined;
      if (stepUpFactorId || factors.data.totp.length > 0) {
        if (!existing) {
          if (readCode === readAuthenticatorCode && factors.data.totp.length > 1) {
            process.stderr.write(`Choose the administrator's existing factor with --step-up-factor-id. Available IDs: ${factors.data.totp.map(({ id }) => id).join(", ")}\n`);
          }
          return denied;
        }
        const code = await readCode({ existingFactorId: existing.id });
        if (!/^\d{6}$/.test(code)) return denied;
        const elevated = await setup.auth.mfa.challengeAndVerify({ factorId: existing.id, code });
        if (elevated.error) return denied;
      }

      const factor = await setup.auth.mfa.enroll({
        factorType: "totp", friendlyName: `eCSkwela administrator ${randomUUID()}`,
      });
      if (factor.error) return denied;
      const code = await readCode({ secret: factor.data.totp.secret });
      if (!/^\d{6}$/.test(code)) return denied;
      const verified = await setup.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code });
      if (verified.error || !verified.data.access_token) return denied;
      const claims = await setup.auth.getClaims(verified.data.access_token);
      const sessionId = z.uuid().safeParse(claims.data?.claims.session_id);
      if (claims.error || !sessionId.success) return denied;

      const result = await client.rpc("assign_administrator", {
        target_id: userId,
        full_name: "Administrator",
        assignment_reason: reference,
        expected_email: email,
        verified_factor_id: factor.data.id,
        setup_session_id: sessionId.data,
        setup_authorization_id: authorizationId,
      });
      if (result.error || result.data !== userId) return denied;
      return { status: "assignment-confirmed" };
    } finally {
      const revoked = await setup.auth.signOut({ scope: "local" });
      if (revoked.error && readCode === readAuthenticatorCode) {
        process.stderr.write("Could not confirm revocation of the owner setup session. Check it in Supabase Auth.\n");
      }
    }
  } catch {
    return denied;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await provisionTrustedAdministrator(process.argv.slice(2));
  console.log(JSON.stringify(result));
  if (result.status === "denied") process.exitCode = 1;
}
