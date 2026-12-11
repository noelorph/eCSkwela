import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "vitest";
import { z } from "zod";
import type { Database } from "../../src/infrastructure/supabase/database.types";
import { executeClaimedPaidJob } from "../../worker/paid-job.ts";
import { assertHostedTestConfiguration, createFixtureRunId } from "../support/hosted-project";

const exec = promisify(execFile);
const fixtureUuid = z.uuid();

async function queryTest(sql: string, mode: "--read-only" | "--yes"): Promise<string> {
  const { origin } = assertHostedTestConfiguration();
  const project = new URL(origin).hostname.split(".")[0];
  const { stdout } = await exec(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
    ["db", "query", `--remote=${project}`, mode, "--output-format", "json", sql],
    { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
  return stdout;
}

test("NFR-PERF-04 keeps the ledger private and scopes paid dispatch to the worker", async () => {
  const data = await queryTest(`
    select coalesce(to_regclass('private.ai_budgets') is not null
      and to_regclass('private.ai_calls') is not null
      and not has_table_privilege('service_role', to_regclass('private.ai_calls'), 'SELECT')
      and not has_table_privilege('authenticated', to_regclass('private.ai_calls'), 'SELECT')
      and has_function_privilege('service_role',
        to_regprocedure('public.reserve_ai_dispatch(uuid,uuid,text,integer,integer,jsonb,text)'), 'EXECUTE')
      and not has_function_privilege('authenticated',
        to_regprocedure('public.reserve_ai_dispatch(uuid,uuid,text,integer,integer,jsonb,text)'), 'EXECUTE'),
      false) as ledger_is_protected`, "--read-only");
  const rows = z.array(z.object({ ledger_is_protected: z.boolean() }));
  expect(z.union([rows, z.object({ rows }).transform((result) => result.rows)]).parse(JSON.parse(data)))
    .toEqual([{ ledger_is_protected: true }]);
}, 35_000);

test("NFR-PERF-04 serializes simulated reservations and settles only the paid job", async () => {
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const workerKey = process.env.ECSKWELA_TEST_WORKER_SUPABASE_SECRET_KEY;
  if (!workerKey?.startsWith("sb_secret_")) throw new Error("Test worker secret is required");
  const client = createClient<Database>(origin, workerKey);
  const publicClient = createClient<Database>(origin, publishableKey);
  const owner = fixtureUuid.parse(randomUUID());
  const budget = fixtureUuid.parse(randomUUID());
  const jobs = Array.from({ length: 4 }, () => fixtureUuid.parse(randomUUID()));
  const scope = createFixtureRunId();
  const request = JSON.stringify({
    model: "gpt-6-luna", reasoning: { effort: "low" }, input: "Mock reference evidence", max_output_tokens: 500,
  });
  const pricing = { model: "gpt-6-luna", version: "hosted-mock-1", inputUsdPerMillion: "1", outputUsdPerMillion: "1" };
  let invocations = 0;

  try {
    await queryTest(`
      do $fixtures$
      begin
        insert into auth.users (id, email) values ('${owner}', '${scope}@example.invalid');
        insert into public.profiles (id, full_name) values ('${owner}', 'AI spending fixture');
        insert into private.ai_budgets (id, scope, simulated, limit_usd, test_limit_usd, dispatch_status)
          values ('${budget}', '${scope}', true, 0.0015, 0.001, 'enabled');
        insert into public.processing_jobs
          (id, owner_id, kind, request_key, target_version_id, ai_budget_id, ai_phase, accepted_at, deadline_at)
          select id, '${owner}', 'recommendation', gen_random_uuid(), '${owner}', '${budget}', 'test',
            now(), now() + interval '60 seconds'
          from unnest(array[${jobs.map((id) => `'${id}'::uuid`).join(",")}]) as job(id);
      end
      $fixtures$;`, "--yes");

    const claims = await Promise.all(jobs.map(async (job) => {
      const { data, error } = await client.rpc("claim_paid_job", { p_job_id: job });
      expect(error).toBeNull();
      return z.object({ id: z.uuid(), execution_token: z.uuid() }).passthrough().parse(data);
    }));

    const provider = {
      mode: "simulated" as const,
      countInput: async () => 500,
      generateOnce: async () => {
        invocations += 1;
        return { status: "incomplete", usage: { input_tokens: 400, output_tokens: 400 } };
      },
    };
    const blocked = await publicClient.rpc("reserve_ai_dispatch", {
      p_job_id: claims[0].id, p_claim_token: claims[0].execution_token,
      p_digest: "a".repeat(64), p_input: 500, p_output: 500, p_pricing: pricing, p_mode: "simulated",
    });
    expect(["42501", "PGRST202"]).toContain(blocked.error?.code);

    const [first, second] = await Promise.all(claims.slice(0, 2).map((claim) =>
      executeClaimedPaidJob(client, claim, { request, pricing, provider })));
    expect([first, second]).toEqual(expect.arrayContaining([
      expect.objectContaining({ ok: false, reason: "incomplete_response" }),
      expect.objectContaining({ ok: false, reason: "insufficient_funds" }),
    ]));
    const dispatched = first.ok || first.reason !== "incomplete_response" ? claims[1] : claims[0];
    expect(await executeClaimedPaidJob(client, dispatched, { request, pricing, provider }))
      .toMatchObject({ ok: false, reason: "already_reserved" });

    let settled = await client.rpc("settle_ai_dispatch", { p_job_id: dispatched.id, p_input: 400, p_output: 400 });
    expect(settled.error).toBeNull();
    settled = await client.rpc("settle_ai_dispatch", { p_job_id: dispatched.id, p_input: 400, p_output: 400 });
    expect(settled.error).toBeNull();

    const smallerRequest = request.replace('"max_output_tokens":500', '"max_output_tokens":100');
    expect(await executeClaimedPaidJob(client, claims[2], {
      request: smallerRequest, pricing, provider: {
        ...provider, countInput: async () => 100,
        generateOnce: async () => {
          invocations += 1;
          throw new Error("Simulated lost response");
        },
      },
    })).toMatchObject({ ok: false, reason: "charge_unknown" });
    const restartedJob = claims[2];
    await queryTest(`
      update public.processing_jobs set claim_expires_at = clock_timestamp() - interval '1 millisecond'
        where id = '${restartedJob.id}' and owner_id = '${owner}' and ai_budget_id = '${budget}';
    `, "--yes");
    const restarted = await client.rpc("claim_paid_job", { p_job_id: restartedJob.id });
    expect(restarted.error).toBeNull();
    expect(await executeClaimedPaidJob(client, restarted.data, { request, pricing, provider }))
      .toMatchObject({ ok: false, reason: "already_reserved" });
    expect(await executeClaimedPaidJob(client, claims[3], {
      request: smallerRequest, pricing, provider: { ...provider, countInput: async () => 100 },
    })).toMatchObject({ ok: false, reason: "insufficient_funds" });
    expect(invocations).toBe(2);
  } finally {
    await queryTest(`
      do $cleanup$
      begin
        delete from private.ai_calls where budget_id = '${budget}'
          and exists (select 1 from private.ai_budgets where id = '${budget}' and simulated and scope = '${scope}');
        delete from public.processing_jobs where ai_budget_id = '${budget}' and owner_id = '${owner}'
          and exists (select 1 from private.ai_budgets where id = '${budget}' and simulated and scope = '${scope}');
        delete from private.ai_budgets where id = '${budget}' and simulated and scope = '${scope}';
        delete from auth.users where id = '${owner}' and email = '${scope}@example.invalid';
      end
      $cleanup$;`, "--yes");
  }
}, 45_000);

test("NFR-PERF-04 settles a live cache-weighted charge exactly once", async () => {
  await queryTest(`
    do $settlement$
    declare
      job uuid := gen_random_uuid();
      real_budget uuid;
      original_status text;
      settlement regprocedure := to_regprocedure('public.settle_live_ai_dispatch(uuid,bigint,bigint,bigint,bigint,bigint,text,text)');
    begin
      begin
        if settlement is null
          or not has_function_privilege('service_role', settlement, 'EXECUTE')
          or has_function_privilege('anon', settlement, 'EXECUTE')
          or has_function_privilege('authenticated', settlement, 'EXECUTE')
        then raise exception 'Expected worker-only live settlement'; end if;

        if private.ai_reservation_price(
          '{"inputUsdPerMillion":"0.10","outputUsdPerMillion":"0.50","cacheWriteUsdPerMillion":"0.125"}', 1000, 200
        ) <> 0.000225 then raise exception 'Incorrect maximum reservation'; end if;

        select id, dispatch_status into strict real_budget, original_status
          from private.ai_budgets where scope = 'real' and not simulated for update;
        insert into private.ai_calls (job_id, budget_id, phase, request_digest, input_tokens, output_cap, pricing, reserved_usd)
          values (job, real_budget, 'test', repeat('a', 64), 1000, 200,
            '{"model":"gpt-6-luna","inputUsdPerMillion":"0.10","outputUsdPerMillion":"0.50","cachedInputUsdPerMillion":"0.01","cacheWriteUsdPerMillion":"0.125"}', 0.000225);

        begin
          perform public.settle_ai_dispatch(job, 1000, 200, 100);
          raise exception 'Simulated settlement accepted a live reservation';
        exception when invalid_parameter_value then null;
        end;

        begin
          perform public.settle_live_ai_dispatch(job, 1000, 200, 100, null, 50, 'req_example', 'resp_example');
          raise exception 'Live settlement accepted missing cache usage';
        exception when invalid_parameter_value then null;
        end;
        if exists (select 1 from private.ai_calls where job_id = job and actual_usd is not null)
        then raise exception 'Unknown cache usage released the reservation'; end if;

        perform public.settle_live_ai_dispatch(job, 1000, 200, 100, 300, 50, 'req_example', 'resp_example');
        perform public.settle_live_ai_dispatch(job, 1000, 200, 100, 300, 50, 'req_example', 'resp_example');
        if not exists (
          select 1 from private.ai_calls where job_id = job and reserved_usd = 0.000225
            and actual_usd = 0.0001985 and actual_cache_write_tokens = 300
            and actual_reasoning_tokens = 50 and provider_request_id = 'req_example'
            and provider_response_id = 'resp_example'
        ) then raise exception 'Incorrect cache-weighted charge or missing usage evidence'; end if;
        if (select dispatch_status from private.ai_budgets where id = real_budget) <> original_status
        then raise exception 'An in-estimate settlement suspended dispatch'; end if;

        begin
          perform public.settle_live_ai_dispatch(job, 1000, 200, 100, 301, 50, 'req_example', 'resp_example');
          raise exception 'Live settlement accepted a conflicting replay';
        exception when invalid_parameter_value then null;
        end;
        raise sqlstate 'PT428';
      exception when sqlstate 'PT428' then null;
      end;
    end
    $settlement$;
  `, "--yes");
}, 35_000);

test("NFR-PERF-04 binds a live rehearsal reservation to one approved input and claim", async () => {
  const sql = await readFile(new URL("../../supabase/tests/live_ai_cases.sql", import.meta.url), "utf8");
  await queryTest(sql, "--yes");
}, 35_000);
