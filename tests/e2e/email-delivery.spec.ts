import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { stat } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { z } from "zod";
import { assertHostedTestConfiguration, createFixtureRunId } from "../support/hosted-project";

const sender = "no-reply@auth.ecskwela.xyz";
const recipient = process.env.ECSKWELA_SMTP_TEST_EMAIL;
const socketPath = process.env.ECSKWELA_SMTP_MAILBOX_SOCKET;
const messageSchema = z.object({
  id: z.string().min(1),
  from: z.literal(sender),
  to: z.email(),
  href: z.string().max(2048),
});
type Message = z.infer<typeof messageSchema>;

test.use({ trace: "off", screenshot: "off", video: "off" });

test("FR-AUTH-01 and FR-AUTH-05 deliver usable confirmation, resend and recovery emails", async ({ page, browser, baseURL }) => {
  test.skip(!recipient || !socketPath, "Requires an authorized inbox and a private mailbox relay socket");
  test.setTimeout(360_000);
  if (!recipient || !z.email().safeParse(recipient).success || !socketPath || !baseURL) {
    throw new Error("Invalid live email test configuration");
  }
  if ((await stat(dirname(socketPath))).mode & 0o077) {
    throw new Error("The mailbox relay must use a private directory");
  }

  const mailbox = recipient;
  const callbackOrigin = new URL(baseURL).origin;
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRole) throw new Error("Live email tests require the test fixture administrator key");
  const auth = { persistSession: false, autoRefreshToken: false };
  const admin = createClient(origin, serviceRole, { auth }).auth.admin;
  const client = createClient(origin, publishableKey, { auth });
  const runId = createFixtureRunId();
  const oldPassword = randomUUID();
  const newPassword = randomUUID();

  async function findRecipient() {
    for (let pageNumber = 1; pageNumber <= 20; pageNumber++) {
      const result = await admin.listUsers({ page: pageNumber, perPage: 100 });
      if (result.error) throw new Error("Could not verify the test recipient's identity");
      const match = result.data.users.find((user) => user.email?.toLowerCase() === mailbox.toLowerCase());
      if (match || result.data.users.length < 100) return match;
    }
    throw new Error("Could not exhaust the fixture identity lookup");
  }

  if (await findRecipient()) throw new Error("The recipient already has an identity in the hosted test project");

  const messages = new Map<string, Message>();
  // The mailbox reader forwards matching received messages over this private socket.
  // The test keeps the links in memory with browser artifacts disabled.
  const relay = createServer(async (request, response) => {
    try {
      if (request.method !== "POST" || Number(request.headers["content-length"]) > 4096) {
        response.writeHead(400).end();
        return;
      }
      let body = "";
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 4096) throw new Error("Mailbox event too large");
      }
      const message = messageSchema.parse(JSON.parse(body));
      if (message.to !== recipient) throw new Error("Unexpected mailbox recipient");
      messages.set(message.id, message);
      response.writeHead(204).end();
    } catch {
      response.writeHead(400).end();
    }
  });

  function deliveredLink(index: number, route: string, type: string): string | null {
    const message = [...messages.values()][index];
    const href = URL.parse(message.href);
    if (!href || href.origin !== callbackOrigin || href.pathname !== route ||
      href.username || href.password || href.hash || href.searchParams.get("type") !== type ||
      !href.searchParams.get("token_hash")) {
      expect.soft(false, `Delivered email should point to the isolated app callback ${route}`).toBe(true);
      return null;
    }
    return href.href;
  }

  async function visitLink(target: Page, href: string, button: string, expectedPath: string) {
    try {
      await target.goto(href, { timeout: 15_000 });
    } catch {
      throw new Error("Browser could not open the delivered Auth link");
    }
    await target.getByRole("button", { name: button, exact: true }).click();
    await expect.poll(() => new URL(target.url()).pathname).toBe(expectedPath);
  }

  async function requestReset(target: Page) {
    await target.goto("/forgot-password");
    await target.getByLabel("Email address", { exact: true }).fill(mailbox);
    await target.getByRole("button", { name: "Send reset link" }).click();
    const status = target.getByRole("main").getByRole("status");
    await expect(status).toHaveText("If an account matches this email, we sent a password reset link.");
  }

  await new Promise<void>((resolve, reject) => {
    relay.once("error", reject);
    relay.listen(socketPath, resolve);
  });

  try {
    await requestReset(page);
    await page.goto("/register");
    await page.getByLabel("Full name").fill(runId);
    await page.getByLabel("Email address", { exact: true }).fill(recipient);
    await page.getByLabel("Password", { exact: true }).fill(oldPassword);
    await page.getByRole("radio", { name: "Student", exact: true }).check();
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page).toHaveURL(/\/confirm-email$/);
    console.info("Waiting for initial confirmation in the authorized inbox");

    const resend = page.getByRole("button", { name: "Resend confirmation email" });
    const resendEmail = page.getByRole("main").getByLabel("Email address", { exact: true });
    await resendEmail.fill(recipient);
    await resend.click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText("The email provider has limited resend requests.");
    const countdown = page.getByText(/^Available in [1-9]\d* seconds?\.$/);
    await expect(countdown).toBeVisible();
    const cooldownMs = Number((await countdown.textContent())?.match(/\d+/)?.[0]) * 1000;
    await expect(resend).toBeDisabled();
    await expect.poll(() => messages.size, { timeout: 90_000 }).toBe(1);
    deliveredLink(0, "/auth/confirm", "email");

    await expect(resend).toBeEnabled({ timeout: 100_000 });
    expect(messages.size).toBe(1);
    await resendEmail.fill(recipient);
    await resend.click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText("If a confirmation is pending, check your email.");
    console.info("Waiting for the requested confirmation resend");
    await expect.poll(() => messages.size, { timeout: 90_000 }).toBe(2);

    const confirmation = deliveredLink(1, "/auth/confirm", "email");
    if (confirmation) {
      await visitLink(page, confirmation, "Confirm email", "/confirm-email/verified");
      await expect(page.getByRole("heading", { name: "Email confirmed" })).toBeVisible();
    } else {
      // Continue checking SMTP delivery even when the callback template fails.
      const user = await findRecipient();
      if (user?.user_metadata.full_name !== runId) throw new Error("Expected the run-owned applicant");
      const marked = await admin.updateUserById(user.id, { email_confirm: true });
      if (marked.error) throw new Error("Could not prepare the temporary applicant for recovery delivery");
    }
    const confirmed = await findRecipient();
    expect(Boolean(confirmed?.email_confirmed_at && confirmed.user_metadata.full_name === runId)).toBe(true);

    const isolated = await browser.newPage();
    try {
      if (confirmation) await visitLink(isolated, confirmation, "Confirm email", "/confirm-email/invalid");
      // Recovery uses the same per-address mail interval as confirmation.
      await expect.poll(async () => {
        const user = await findRecipient();
        const sentAt = Date.parse(user?.confirmation_sent_at ?? "");
        return Number.isFinite(sentAt) && Date.now() - sentAt > cooldownMs + 2_000;
      }, { timeout: 75_000, intervals: [1000, 2000, 5000] }).toBe(true);
      await requestReset(page);
      console.info("Waiting for password recovery in the authorized inbox");
      await expect.poll(() => messages.size, { timeout: 90_000 }).toBe(3);
      const recovery = deliveredLink(2, "/auth/recovery", "recovery");
      if (!recovery) return;
      await visitLink(page, recovery, "Continue to reset password", "/reset-password");
      await page.getByLabel("New password").fill(newPassword);
      await page.getByLabel("Confirm password").fill(newPassword);
      await page.getByRole("button", { name: "Update password" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Password updated" })).toBeVisible();
      await visitLink(isolated, recovery, "Continue to reset password", "/reset-password/invalid");
    } finally {
      await isolated.close();
    }

    const oldLogin = await client.auth.signInWithPassword({ email: recipient, password: oldPassword });
    expect(oldLogin.error?.code).toBe("invalid_credentials");
    const login = await client.auth.signInWithPassword({ email: recipient, password: newPassword });
    expect(!login.error && login.data.user?.id === confirmed?.id).toBe(true);
    const access = await client.rpc("sign_in_access_state");
    expect(access.error).toBeNull();
    expect(access.data).toBe("pending");
    await client.auth.signOut();
  } finally {
    try {
      const user = await findRecipient();
      if (user?.user_metadata.full_name === runId) {
        const removed = await admin.deleteUser(user.id);
        if (removed.error || (await admin.getUserById(user.id)).error?.status !== 404) {
          throw new Error("Could not verify removal of the temporary email test identity");
        }
      }
    } finally {
      await new Promise<void>((resolve) => relay.close(() => resolve()));
    }
  }
});
