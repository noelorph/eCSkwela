do $test$
declare
  account uuid := gen_random_uuid();
  target uuid := gen_random_uuid();
  unrelated_target uuid := gen_random_uuid();
  live_budget uuid;
  mock_budget uuid := '2c40b937-e77e-4736-8b0c-d36dbf62ea7b';
  first_job public.processing_jobs;
  next_job public.processing_jobs;
  approved_digest text := repeat('b', 64);
  accepted timestamptz;
  request_digest text := repeat('a', 64);
  price jsonb := '{"version":"luna-standard-global-2026-12-09","model":"gpt-6-luna","context":"standard-global-30m","verifiedOn":"2026-12-09","reference":"https://developers.openai.com/api/docs/models/gpt-6-luna#pricing","inputUsdPerMillion":"0.10","cachedInputUsdPerMillion":"0.01","cacheWriteUsdPerMillion":"0.125","outputUsdPerMillion":"0.50"}';
begin
  begin
    if to_regclass('private.ai_live_permits') is null then
      raise exception 'Expected a protected rehearsal allowlist';
    end if;
    if has_table_privilege('service_role', 'private.ai_live_permits', 'INSERT')
      or has_table_privilege('authenticated', 'private.ai_live_permits', 'SELECT')
      or has_function_privilege('service_role',
        'private.reserve_live_ai_dispatch(uuid,uuid,text,integer,integer,jsonb,text)', 'EXECUTE') then
      raise exception 'The allowlist and raw live reservation must be private';
    end if;

    insert into auth.users (id, email) values (account, 'ecskwela-test-' || account || '@example.invalid');
    insert into public.profiles(id, full_name) values (account, 'Isolated test');
    update private.ai_budgets set dispatch_status = 'unreconciled', phase = 'test'
      where scope = 'real' returning id into strict live_budget;
    insert into private.ai_live_permits (kind, owner_id, target_id, input_digest, approval_reference)
      values ('recommendation', account, target, approved_digest, 'isolated-test-first');

    accepted := clock_timestamp();
    insert into public.processing_jobs (owner_id, kind, request_key, target_version_id, ai_budget_id, ai_phase,
      accepted_at, deadline_at)
      values (account, 'recommendation', gen_random_uuid(), unrelated_target,
        private.select_rehearsal_budget('recommendation', account, unrelated_target, mock_budget), 'test',
        accepted, accepted + interval '60 seconds') returning * into next_job;
    if next_job.ai_budget_id <> mock_budget then raise exception 'Unrelated paths must remain simulated'; end if;

    accepted := clock_timestamp();
    insert into public.processing_jobs (owner_id, kind, request_key, target_version_id, ai_budget_id, ai_phase,
      accepted_at, deadline_at)
      values (account, 'recommendation', gen_random_uuid(), target,
        private.select_rehearsal_budget('recommendation', account, target, mock_budget), 'test',
        accepted, accepted + interval '60 seconds') returning * into first_job;
    if first_job.ai_budget_id <> live_budget then raise exception 'Expected trusted live budget selection'; end if;
    first_job := public.claim_paid_job(first_job.id);

    if private.reserve_live_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'dispatch_disabled' then raise exception 'Unreconciled budget granted'; end if;
    update private.ai_budgets set dispatch_status = 'enabled', prior_usd = 2 where id = live_budget;
    if private.reserve_live_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'insufficient_funds' then raise exception 'Exhausted budget granted'; end if;
    update private.ai_budgets set prior_usd = 0 where id = live_budget;
    update private.ai_budgets set phase = 'demo' where id = live_budget;
    if private.reserve_live_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'dispatch_disabled' then raise exception 'Demo phase granted a rehearsal reservation'; end if;
    update private.ai_budgets set phase = 'test' where id = live_budget;
    begin
      perform private.reserve_live_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200,
        price - 'cacheWriteUsdPerMillion', approved_digest);
      raise exception 'Unverified price granted a rehearsal reservation';
    exception when invalid_parameter_value then null;
    end;
    if private.reserve_live_ai_dispatch(first_job.id, gen_random_uuid(), request_digest, 1000, 200, price,
      approved_digest) <> 'claim_expired' then raise exception 'Stale claim granted'; end if;
    if private.reserve_live_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200, price,
      repeat('c', 64)) <> 'dispatch_disabled' then raise exception 'Unapproved input granted'; end if;
    if public.reserve_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200, price,
      'live') <> 'dispatch_disabled' then raise exception 'Generic reservation bypassed workflow guard'; end if;
    if exists (select 1 from private.ai_calls where job_id = first_job.id) then
      raise exception 'Refusal left a reservation';
    end if;

    if private.reserve_live_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'granted' then raise exception 'Authorized claim not granted'; end if;
    if private.reserve_live_ai_dispatch(first_job.id, first_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'already_reserved' then raise exception 'Duplicate claim granted'; end if;
    if not exists (select 1 from private.ai_calls where job_id = first_job.id and reserved_usd = 0.000225) then
      raise exception 'Wrong reservation';
    end if;

    accepted := clock_timestamp();
    insert into public.processing_jobs (owner_id, kind, request_key, target_version_id, ai_budget_id, ai_phase,
      accepted_at, deadline_at)
      values (account, 'recommendation', gen_random_uuid(), target,
        private.select_rehearsal_budget('recommendation', account, target, mock_budget), 'test',
        accepted, accepted + interval '60 seconds') returning * into next_job;
    next_job := public.claim_paid_job(next_job.id);
    if private.reserve_live_ai_dispatch(next_job.id, next_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'dispatch_disabled' then raise exception 'Consumed permit granted to another job'; end if;
    begin
      perform private.rearm_unsent_live_permit(first_job.id, 'isolated-test-proven-unsent');
      raise exception 'A running job must not be rearmed';
    exception when invalid_parameter_value then null;
    end;
    perform public.transition_paid_job(first_job.id, first_job.execution_token, 'failed', 'claim_expired');
    perform private.rearm_unsent_live_permit(first_job.id, 'isolated-test-proven-unsent');
    perform private.rearm_unsent_live_permit(first_job.id, 'isolated-test-proven-unsent');
    if not exists (select 1 from private.ai_calls where job_id = first_job.id and settled_at is not null and actual_usd = 0)
      then raise exception 'Proven unsent call was not reconciled'; end if;
    if private.reserve_live_ai_dispatch(next_job.id, next_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'dispatch_disabled' then raise exception 'Replacement applied to a previously admitted job'; end if;
    accepted := clock_timestamp();
    insert into public.processing_jobs (owner_id, kind, request_key, target_version_id, ai_budget_id, ai_phase,
      accepted_at, deadline_at)
      values (account, 'recommendation', gen_random_uuid(), target,
        private.select_rehearsal_budget('recommendation', account, target, mock_budget), 'test',
        accepted, accepted + interval '60 seconds') returning * into next_job;
    next_job := public.claim_paid_job(next_job.id);
    if private.reserve_live_ai_dispatch(next_job.id, next_job.execution_token, request_digest, 1000, 200, price,
      approved_digest) <> 'granted' then raise exception 'Audited replacement permit was not available'; end if;
    if private.has_settled_workflow_call(first_job) or private.has_settled_workflow_call(next_job) then
      raise exception 'An unsent or unsettled call authorized a result';
    end if;
    perform public.settle_live_ai_dispatch(next_job.id, 0, 0, 0, 0);
    if not private.has_settled_workflow_call(next_job) then
      raise exception 'The matching settled live call did not authorize a result';
    end if;
    next_job.ai_phase := 'demo';
    if private.has_settled_workflow_call(next_job) then
      raise exception 'A different phase authorized a result';
    end if;
    next_job.ai_phase := 'test';
    perform public.transition_paid_job(next_job.id, next_job.execution_token, 'failed', 'incomplete_response');
    begin
      perform private.rearm_unsent_live_permit(next_job.id, 'isolated-test-zero-is-not-proof');
      raise exception 'Known provider usage was rearmed from a zero charge';
    exception when invalid_parameter_value then null;
    end;
    raise sqlstate 'PT428';
  exception when sqlstate 'PT428' then null;
  end;
end;
$test$;
