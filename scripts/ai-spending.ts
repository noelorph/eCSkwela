import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../src/infrastructure/supabase/database.types";

const projectRef = "mabcyssdrnklhzvizoof";
const origin = `https://${projectRef}.supabase.co`;
const usd = z.string().regex(/^\d{1,8}(?:\.\d{1,12})?$/);
const commandSchema = z.strictObject({
  action: z.enum(["status", "reconcile", "resolve", "demo"]),
  "project-ref": z.literal(projectRef),
  evidence: z.string().trim().min(1).max(200).optional(),
  "job-id": z.uuid().optional(),
  amount: usd.optional(),
});
const phase = z.enum(["test", "demo"]);
const balanceSchema = z.object({
  phase,
  dispatch_status: z.enum(["unreconciled", "enabled", "provider_credits", "estimate_exceeded"]),
  available_usd: usd,
  prior_usd: usd,
  open_reservations: z.array(z.object({ job_id: z.uuid(), phase, reserved_usd: usd })),
});

type Target = { origin: string; publishableKey: string; operatorToken: string };
type SpendingArguments = Database["public"]["Functions"]["operate_ai_spending"]["Args"];

async function operate(target: Target, args: SpendingArguments): Promise<unknown> {
  const client = createClient<Database>(target.origin, target.publishableKey, {
    accessToken: async () => target.operatorToken,
  });
  const { data, error } = await client.rpc("operate_ai_spending", args);
  if (error) throw new Error(`Spending operation failed (${error.code})`);
  return data;
}

export async function runAiSpendingCommand(
  args: string[],
  env: Readonly<Record<string, string | undefined>>,
  call: (target: Target, args: SpendingArguments) => Promise<unknown> = operate,
): Promise<z.infer<typeof balanceSchema>> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    tokens: true,
    options: {
      "project-ref": { type: "string" },
      evidence: { type: "string" },
      "job-id": { type: "string" },
      amount: { type: "string" },
    },
  });
  const options = parsed.tokens.flatMap((token) => token.kind === "option" ? [token.name] : []);
  if (parsed.positionals.length !== 1 || options.length !== new Set(options).size) {
    throw new Error("Specify one operation and one value per option");
  }

  const { action, evidence, "job-id": jobId, amount } = commandSchema.parse({
    ...parsed.values, action: parsed.positionals[0],
  });
  if ((action === "status") !== (evidence === undefined)
      || (action === "resolve") !== (jobId !== undefined)
      || (action === "resolve" && amount === undefined)
      || (amount !== undefined && action !== "resolve" && action !== "reconcile")) {
    throw new Error("Provide evidence for a change and a job ID and amount when resolving a charge");
  }

  const configuredUrl = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  if (configuredUrl !== origin && configuredUrl !== origin + "/") {
    throw new Error("The configured Supabase URL does not match the real spending project");
  }

  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const operatorToken = env.SUPABASE_SPENDING_OPERATOR_TOKEN;
  if (!publishableKey?.startsWith("sb_publishable_") || !operatorToken) {
    throw new Error("Provide the project's publishable key and a live spending-operator token");
  }

  const result = await call({ origin, publishableKey, operatorToken }, {
    p_action: action,
    ...(evidence === undefined ? {} : { p_evidence: evidence }),
    ...(jobId === undefined ? {} : { p_job_id: jobId }),
    ...(amount === undefined ? {} : { p_amount: amount }),
  });
  return balanceSchema.parse(result);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runAiSpendingCommand(process.argv.slice(2), process.env);
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : "Spending operation failed") + "\n");
    process.exitCode = 1;
  }
}
