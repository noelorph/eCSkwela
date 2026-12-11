alter table private.ai_calls
  add column actual_cache_write_tokens bigint check (
    actual_cache_write_tokens between 0 and actual_input_tokens - coalesce(actual_cached_input_tokens, 0)),
  add column actual_reasoning_tokens bigint check (actual_reasoning_tokens between 0 and actual_output_tokens),
  add column provider_request_id text check (length(provider_request_id) between 1 and 255),
  add column provider_response_id text check (length(provider_response_id) between 1 and 255);

create function private.ai_reservation_price(p_pricing jsonb, p_input bigint, p_output bigint)
returns numeric language sql immutable strict set search_path = '' as $$
  select (p_input * greatest((p_pricing->>'inputUsdPerMillion')::numeric,
      (p_pricing->>'cacheWriteUsdPerMillion')::numeric)
    + p_output * (p_pricing->>'outputUsdPerMillion')::numeric) * 0.000001::numeric
$$;

revoke all on function private.ai_reservation_price(jsonb, bigint, bigint)
  from public, anon, authenticated, service_role;

create or replace function public.reserve_ai_dispatch(
  p_job_id uuid, p_claim_token uuid, p_digest text, p_input integer, p_output integer,
  p_pricing jsonb, p_mode text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  budget private.ai_budgets;
  job public.processing_jobs;
  maximum numeric;
  checked_at timestamptz;
begin
  select b.* into budget from private.ai_budgets b
    join public.processing_jobs j on j.ai_budget_id = b.id where j.id = p_job_id for update of b;
  if not found then return 'claim_expired'; end if;

  select * into job from public.processing_jobs where id = p_job_id for update;
  checked_at := clock_timestamp();
  if not found or job.ai_budget_id is distinct from budget.id or job.state <> 'running'
    or job.execution_token is distinct from p_claim_token or job.claim_expires_at <= checked_at
    or job.deadline_at <= checked_at then return 'claim_expired'; end if;

  if exists (select 1 from private.ai_calls where job_id = job.id) then return 'already_reserved'; end if;
  if budget.dispatch_status <> 'enabled' or budget.phase <> job.ai_phase
    or not budget.simulated or p_mode is distinct from 'simulated'
  then return 'dispatch_disabled'; end if;

  if p_input is null or p_output is null or p_input <= 0 or p_output <= 0
    or (job.kind = 'recommendation' and (p_input > 24000 or p_output > 6000))
    or (job.kind in ('course_draft', 'assessment_draft') and (p_input > 48000 or p_output > 12000))
    or coalesce(p_digest, '') !~ '^[a-f0-9]{64}$'
    or coalesce(p_pricing->>'model', '') <> 'gpt-6-luna'
    or coalesce(btrim(p_pricing->>'version'), '') = ''
    or coalesce(p_pricing->>'inputUsdPerMillion', '') !~ '^[0-9]{1,8}([.][0-9]{1,6})?$'
    or coalesce(p_pricing->>'outputUsdPerMillion', '') !~ '^[0-9]{1,8}([.][0-9]{1,6})?$'
    or (p_pricing->>'inputUsdPerMillion')::numeric <= 0
    or (p_pricing->>'outputUsdPerMillion')::numeric <= 0
    or (p_pricing ? 'cachedInputUsdPerMillion' and (
      coalesce(p_pricing->>'cachedInputUsdPerMillion', '') !~ '^[0-9]{1,8}([.][0-9]{1,6})?$'
      or (p_pricing->>'cachedInputUsdPerMillion')::numeric <= 0
      or (p_pricing->>'cachedInputUsdPerMillion')::numeric > (p_pricing->>'inputUsdPerMillion')::numeric
    ))
    or (p_pricing ? 'cacheWriteUsdPerMillion' and (
      coalesce(p_pricing->>'cacheWriteUsdPerMillion', '') !~ '^[0-9]{1,8}([.][0-9]{1,6})?$'
      or (p_pricing->>'cacheWriteUsdPerMillion')::numeric <= 0
    ))
  then raise invalid_parameter_value; end if;

  maximum := private.ai_reservation_price(p_pricing, p_input, p_output);
  if maximum > private.ai_available_usd(budget) then return 'insufficient_funds'; end if;

  insert into private.ai_calls (job_id, budget_id, phase, request_digest, input_tokens, output_cap, pricing, reserved_usd)
    values (job.id, budget.id, budget.phase, p_digest, p_input, p_output, p_pricing, maximum)
    on conflict (job_id) do nothing;
  if not found then return 'already_reserved'; end if;
  return 'granted';
end;
$$;

create or replace function public.settle_ai_dispatch(
  p_job_id uuid, p_input bigint, p_output bigint, p_cached_input bigint default 0
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  call private.ai_calls;
  actual numeric;
begin
  if p_input is null or p_output is null or p_input < 0 or p_output < 0
    or p_cached_input is null or p_cached_input < 0 or p_cached_input > p_input
    then raise invalid_parameter_value; end if;
  perform 1 from private.ai_budgets b join private.ai_calls c on c.budget_id = b.id
    where c.job_id = p_job_id for update of b;
  if not found then raise no_data_found; end if;
  select * into call from private.ai_calls where job_id = p_job_id;
  if not exists (select 1 from private.ai_budgets where id = call.budget_id and simulated)
    then raise invalid_parameter_value; end if;
  if p_cached_input > 0 and call.pricing->>'cachedInputUsdPerMillion' is null
    then raise invalid_parameter_value; end if;
  actual := private.ai_usage_price(call.pricing, p_input - p_cached_input, p_output)
    + p_cached_input * coalesce((call.pricing->>'cachedInputUsdPerMillion')::numeric, 0) * 0.000001::numeric;
  if call.actual_usd is not null then
    if call.actual_usd <> actual or (call.actual_input_tokens is not null and (
      call.actual_input_tokens is distinct from p_input or call.actual_output_tokens is distinct from p_output
      or call.actual_cached_input_tokens is distinct from p_cached_input
    )) then raise invalid_parameter_value; end if;
    return;
  end if;
  update private.ai_calls set actual_input_tokens = p_input, actual_output_tokens = p_output,
    actual_cached_input_tokens = p_cached_input, actual_usd = actual, settled_at = clock_timestamp()
    where job_id = p_job_id;
  if actual > call.reserved_usd then
    update private.ai_budgets set dispatch_status = 'estimate_exceeded' where id = call.budget_id;
  end if;
end;
$$;

create function public.settle_live_ai_dispatch(
  p_job_id uuid, p_input bigint, p_output bigint, p_cached_input bigint, p_cache_write bigint,
  p_reasoning bigint default null, p_provider_request_id text default null, p_provider_response_id text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  call private.ai_calls;
  actual numeric;
begin
  if p_input is null or p_output is null or p_input < 0 or p_output < 0
    or p_cached_input is null or p_cached_input not between 0 and p_input
    or p_cache_write is null or p_cache_write not between 0 and p_input - p_cached_input
    or p_reasoning not between 0 and p_output
    or length(p_provider_request_id) not between 1 and 255
    or length(p_provider_response_id) not between 1 and 255
  then raise invalid_parameter_value; end if;

  perform 1 from private.ai_budgets b join private.ai_calls c on c.budget_id = b.id
    where c.job_id = p_job_id and not b.simulated for update of b;
  if not found then raise no_data_found; end if;
  select * into strict call from private.ai_calls where job_id = p_job_id;
  if call.pricing->>'cacheWriteUsdPerMillion' is null or call.pricing->>'cachedInputUsdPerMillion' is null
    then raise invalid_parameter_value; end if;

  actual := private.ai_usage_price(call.pricing, p_input - p_cached_input - p_cache_write, p_output)
    + (p_cached_input * (call.pricing->>'cachedInputUsdPerMillion')::numeric
      + p_cache_write * (call.pricing->>'cacheWriteUsdPerMillion')::numeric) * 0.000001::numeric;

  if call.actual_usd is not null then
    if call.actual_usd is distinct from actual
      or call.actual_input_tokens is distinct from p_input
      or call.actual_output_tokens is distinct from p_output
      or call.actual_cached_input_tokens is distinct from p_cached_input
      or call.actual_cache_write_tokens is distinct from p_cache_write
      or call.actual_reasoning_tokens is distinct from p_reasoning
      or call.provider_request_id is distinct from p_provider_request_id
      or call.provider_response_id is distinct from p_provider_response_id
    then raise invalid_parameter_value; end if;
    return;
  end if;

  update private.ai_calls set actual_input_tokens = p_input, actual_output_tokens = p_output,
    actual_cached_input_tokens = p_cached_input, actual_cache_write_tokens = p_cache_write,
    actual_reasoning_tokens = p_reasoning, provider_request_id = p_provider_request_id,
    provider_response_id = p_provider_response_id, actual_usd = actual, settled_at = clock_timestamp()
    where job_id = p_job_id;

  if actual > call.reserved_usd then
    update private.ai_budgets set dispatch_status = 'estimate_exceeded' where id = call.budget_id;
  end if;
end;
$$;

revoke all on function public.settle_live_ai_dispatch(uuid,bigint,bigint,bigint,bigint,bigint,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.settle_live_ai_dispatch(uuid,bigint,bigint,bigint,bigint,bigint,text,text)
  to service_role;
