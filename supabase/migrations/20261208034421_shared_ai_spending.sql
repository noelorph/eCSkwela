create table private.ai_budgets (
  id uuid primary key default gen_random_uuid(),
  scope text not null unique,
  simulated boolean not null,
  limit_usd numeric not null check (limit_usd > 0 and limit_usd <= 5),
  test_limit_usd numeric not null check (test_limit_usd between 0 and limit_usd),
  phase text not null default 'test' check (phase in ('test', 'demo')),
  dispatch_status text not null default 'unreconciled'
    check (dispatch_status in ('unreconciled', 'enabled', 'provider_credits', 'estimate_exceeded')),
  prior_usd numeric not null default 0 check (prior_usd >= 0 and prior_usd < 'Infinity'::numeric),
  check ((simulated and scope ~ '^ecskwela-test-[0-9a-f-]+$')
      or (not simulated and scope = 'real' and limit_usd = 5 and test_limit_usd = 2))
);
insert into private.ai_budgets (scope, simulated, limit_usd, test_limit_usd)
  values ('real', false, 5, 2);

alter table public.processing_jobs
  alter column source_file_id drop not null,
  alter column input_draft_revision drop not null,
  alter column queue_message_id drop not null,
  drop constraint processing_jobs_kind_check,
  drop constraint processing_jobs_failure_code_check,
  add constraint processing_jobs_failure_code_check check (
    failure_code in ('invalid_input', 'unreadable', 'temporary_failure', 'cancelled', 'stale_draft', 'access_lost', 'timed_out')
    or (kind <> 'document_extraction' and failure_code in (
      'invalid_request', 'request_bounds', 'pricing_unavailable', 'count_unavailable', 'ledger_unavailable',
      'already_reserved', 'insufficient_funds', 'dispatch_disabled', 'claim_expired', 'charge_unknown',
      'provider_credits_exhausted', 'incomplete_response'
    ))
  ),
  drop constraint processing_jobs_check2,
  add column ai_budget_id uuid references private.ai_budgets(id),
  add column ai_phase text check (ai_phase in ('test', 'demo')),
  add constraint processing_job_retry_identity unique (id, owner_id, kind, target_version_id),
  add constraint processing_job_retry_lineage
    foreign key (retry_of_job_id, owner_id, kind, target_version_id)
    references public.processing_jobs(id, owner_id, kind, target_version_id),
  add constraint processing_job_kind_shape check (
    (kind = 'document_extraction' and source_file_id is not null and input_draft_revision is not null
      and queue_message_id is not null and ai_budget_id is null and ai_phase is null
      and deadline_at = accepted_at + interval '10 minutes')
    or (kind in ('course_draft', 'assessment_draft', 'recommendation', 'chat')
      and queue_message_id is null and ai_budget_id is not null and ai_phase is not null
      and non_ai_retry_count = 0 and deadline_at > accepted_at
      and (
        (kind in ('course_draft', 'assessment_draft') and input_draft_revision is not null
          and active_time <= interval '2 minutes' and deadline_at <= accepted_at + interval '10 minutes')
        or (kind in ('recommendation', 'chat') and source_file_id is null
          and input_draft_revision is null and live_target_version_id is null
          and (kind = 'chat' or deadline_at <= accepted_at + interval '60 seconds')
          and deadline_at <= accepted_at + interval '5 minutes')
      ))
  );

drop index public.processing_jobs_authoring_slot_idx;
create unique index processing_jobs_authoring_slot_idx on public.processing_jobs ((1))
  where kind = 'document_extraction' and state = 'running';
create index processing_jobs_paid_queue_idx on public.processing_jobs (kind, accepted_at, id)
  where ai_budget_id is not null and state in ('queued', 'running');

create table private.ai_calls (
  job_id uuid primary key,
  budget_id uuid not null references private.ai_budgets(id),
  phase text not null check (phase in ('test', 'demo')),
  request_digest text not null check (request_digest ~ '^[a-f0-9]{64}$'),
  input_tokens integer not null check (input_tokens > 0),
  output_cap integer not null check (output_cap > 0),
  pricing jsonb not null,
  reserved_usd numeric not null check (reserved_usd > 0 and reserved_usd < 'Infinity'::numeric),
  may_have_dispatched_at timestamptz not null default clock_timestamp(),
  actual_input_tokens bigint check (actual_input_tokens >= 0),
  actual_output_tokens bigint check (actual_output_tokens >= 0),
  actual_cached_input_tokens bigint check (actual_cached_input_tokens between 0 and actual_input_tokens),
  actual_usd numeric check (actual_usd >= 0 and actual_usd < 'Infinity'::numeric),
  settled_at timestamptz,
  check ((actual_usd is null) = (settled_at is null))
);
create index ai_calls_budget_idx on private.ai_calls (budget_id);

alter table private.ai_budgets enable row level security;
alter table private.ai_calls enable row level security;
revoke all on private.ai_budgets, private.ai_calls from public, anon, authenticated, service_role;

create function private.ai_usage_price(p_pricing jsonb, p_input bigint, p_output bigint)
returns numeric language sql immutable strict set search_path = '' as $$
  select (p_input * (p_pricing->>'inputUsdPerMillion')::numeric
    + p_output * (p_pricing->>'outputUsdPerMillion')::numeric) * 0.000001::numeric
$$;

create function private.ai_available_usd(p_budget private.ai_budgets)
returns numeric language sql stable strict set search_path = '' as $$
  select greatest(0, case when p_budget.phase = 'test' then p_budget.test_limit_usd
      - coalesce(sum(coalesce(actual_usd, reserved_usd)) filter (where phase = 'test'), 0)
    else p_budget.limit_usd - coalesce(sum(coalesce(actual_usd, reserved_usd)), 0)
    end - p_budget.prior_usd)
  from private.ai_calls where budget_id = p_budget.id
$$;

create function public.reserve_ai_dispatch(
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
    or p_mode is distinct from (case when budget.simulated then 'simulated' else 'live' end)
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
  then raise invalid_parameter_value; end if;

  maximum := private.ai_usage_price(p_pricing, p_input, p_output);
  if maximum > private.ai_available_usd(budget) then return 'insufficient_funds'; end if;

  insert into private.ai_calls (job_id, budget_id, phase, request_digest, input_tokens, output_cap, pricing, reserved_usd)
    values (job.id, budget.id, budget.phase, p_digest, p_input, p_output, p_pricing, maximum)
    on conflict (job_id) do nothing;
  if not found then return 'already_reserved'; end if;
  return 'granted';
end;
$$;

create function public.settle_ai_dispatch(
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

create function public.suspend_ai_dispatch_for_credits(p_job_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update private.ai_budgets b set dispatch_status = 'provider_credits'
    from private.ai_calls c where c.job_id = p_job_id and b.id = c.budget_id;
  if not found then raise no_data_found; end if;
end;
$$;

revoke all on function private.ai_available_usd(private.ai_budgets),
  private.ai_usage_price(jsonb, bigint, bigint) from public, anon, authenticated, service_role;
revoke all on function public.reserve_ai_dispatch(uuid, uuid, text, integer, integer, jsonb, text),
  public.settle_ai_dispatch(uuid, bigint, bigint, bigint), public.suspend_ai_dispatch_for_credits(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.reserve_ai_dispatch(uuid, uuid, text, integer, integer, jsonb, text),
  public.settle_ai_dispatch(uuid, bigint, bigint, bigint), public.suspend_ai_dispatch_for_credits(uuid)
  to service_role;

create or replace function public.claim_extraction_job()
returns public.processing_jobs language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs;
  delivery record;
  checked_at timestamptz;
  failure text;
begin
  perform pg_advisory_xact_lock(5250301);
  select * into job from public.processing_jobs where kind = 'document_extraction' and state = 'running';
  if found then
    select * into job from public.processing_jobs where id = job.id for update;
    checked_at := clock_timestamp();
    if job.state = 'running' and job.claim_expires_at > checked_at then return null; end if;
    if job.state = 'running' then
      failure := case
        when job.deadline_at <= checked_at or private.extraction_active_time(job, checked_at) >= interval '300 seconds'
          then 'timed_out'
        when job.non_ai_retry_count = 1 then 'temporary_failure'
      end;
      if failure is null then
        perform private.requeue_extraction(job, checked_at);
      else
        perform private.set_extraction_state(job, checked_at, 'failed', failure, job.non_ai_retry_count);
        perform pgmq.delete('authoring', job.queue_message_id);
      end if;
    end if;
    -- Release the job lock before any claim takes a draft lock. Draft deletion takes the draft first.
    return null;
  end if;

  select * into delivery from pgmq.read('authoring', 30, 1);
  if not found then return null; end if;
  select * into job from public.processing_jobs where kind = 'document_extraction' and queue_message_id = delivery.msg_id
    and delivery.message = jsonb_build_object('job_id', id);
  if not found then
    raise exception 'Authoring delivery lacks a canonical job' using errcode = '23514';
  end if;
  failure := private.extraction_authority_failure(job);
  select * into job from public.processing_jobs where kind = 'document_extraction' and queue_message_id = delivery.msg_id for update;
  if job.state in ('succeeded', 'failed') then
    perform pgmq.delete('authoring', delivery.msg_id);
    return null;
  end if;
  checked_at := clock_timestamp();
  if job.deadline_at <= checked_at or job.active_time >= interval '300 seconds' then failure := 'timed_out'; end if;
  if failure is not null then
    perform private.set_extraction_state(job, checked_at, 'failed', failure, job.non_ai_retry_count);
    perform pgmq.delete('authoring', delivery.msg_id);
    return null;
  end if;
  perform pgmq.set_vt('authoring', delivery.msg_id, 30);
  update public.processing_jobs set state = 'running', execution_token = gen_random_uuid(),
    started_at = coalesce(started_at, checked_at), execution_started_at = checked_at,
    claim_expires_at = least(checked_at + interval '30 seconds', deadline_at,
      checked_at + interval '300 seconds' - active_time)
  where id = job.id returning * into job;
  return job;
end;
$$;

create or replace function public.transition_extraction_job(
  p_job_id uuid, p_execution_token uuid, p_outcome text default null, p_failure_code text default null,
  p_extractor_version text default null, p_warnings text[] default '{}', p_segments jsonb default '[]'
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs;
  checked_at timestamptz;
  failure text;
  remaining interval;
  new_expiry timestamptz;
begin
  perform pg_advisory_xact_lock(5250301);
  select * into job from public.processing_jobs where kind = 'document_extraction' and id = p_job_id;
  if not found then return false; end if;
  failure := private.extraction_authority_failure(job);
  select * into job from public.processing_jobs where kind = 'document_extraction' and id = p_job_id for update;
  checked_at := clock_timestamp();
  if job.state <> 'running' or job.execution_token is distinct from p_execution_token
    or job.claim_expires_at <= checked_at then return false; end if;

  if failure is not null then
    perform private.set_extraction_state(job, checked_at, 'failed', failure, job.non_ai_retry_count);
    perform pgmq.delete('authoring', job.queue_message_id);
    return false;
  end if;
  remaining := interval '300 seconds' - private.extraction_active_time(job, checked_at);
  if p_outcome is null then
    new_expiry := least(checked_at + interval '30 seconds', job.deadline_at, checked_at + remaining);
    perform 1 from pgmq.set_vt('authoring', job.queue_message_id, 30) where msg_id = job.queue_message_id;
    if not found then return false; end if;
    update public.processing_jobs set claim_expires_at = new_expiry where id = job.id;
    return true;
  end if;

  if p_outcome = 'retry' and p_failure_code = 'temporary_failure' and job.non_ai_retry_count = 0 then
    perform private.requeue_extraction(job, checked_at);
    return true;
  end if;
  if p_outcome = 'retry' and p_failure_code = 'temporary_failure' then p_outcome := 'failed'; end if;
  if not ((p_outcome = 'succeeded' and p_failure_code is null and p_extractor_version is not null)
    or (p_outcome = 'failed' and coalesce(p_failure_code in ('invalid_input', 'unreadable', 'temporary_failure'), false)))
  then raise exception 'Invalid extraction transition' using errcode = '22023'; end if;

  if p_extractor_version is not null then
    perform private.store_extraction_run(job, checked_at, p_outcome, p_extractor_version, p_warnings, p_segments);
  end if;
  checked_at := clock_timestamp();
  if checked_at >= job.claim_expires_at then
    -- Roll back any result built during this transaction after its authority expired.
    raise exception 'Extraction claim has expired' using errcode = '55000';
  end if;
  perform private.set_extraction_state(job, checked_at, p_outcome, p_failure_code, job.non_ai_retry_count);
  perform pgmq.delete('authoring', job.queue_message_id);
  return true;
end;
$$;

create table private.ai_spending_operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table private.ai_spending_operations (
  budget_id uuid not null references private.ai_budgets(id),
  evidence text not null,
  action text not null,
  actor_id uuid not null,
  job_id uuid,
  amount_usd numeric,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (budget_id, evidence, action)
);
alter table private.ai_spending_operators enable row level security;
alter table private.ai_spending_operations enable row level security;
revoke all on private.ai_spending_operators, private.ai_spending_operations
  from public, anon, authenticated, service_role;

create function public.operate_ai_spending(
  p_action text, p_evidence text default null, p_job_id uuid default null, p_amount text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  budget private.ai_budgets;
  operation private.ai_spending_operations;
  amount numeric;
  evidence_ref text := btrim(p_evidence);
begin
  if not private.has_live_session() or not exists (
    select 1 from private.ai_spending_operators where user_id = actor
  ) then raise insufficient_privilege; end if;

  if p_action is null or p_action not in ('status', 'reconcile', 'resolve', 'demo')
    or (p_action <> 'status' and (evidence_ref is null or length(evidence_ref) not between 1 and 200))
    or (p_action = 'resolve') <> (p_job_id is not null)
    or (p_action = 'resolve' and p_amount is null)
    or (p_amount is not null and (p_action not in ('resolve', 'reconcile')
      or p_amount !~ '^[0-9]{1,8}([.][0-9]{1,12})?$'))
  then raise invalid_parameter_value; end if;
  amount := p_amount::numeric;

  select * into strict budget from private.ai_budgets where scope = 'real' for update;
  if p_action <> 'status' then
    select * into operation from private.ai_spending_operations o
      where o.budget_id = budget.id and o.evidence = evidence_ref and o.action = p_action;
    if found then
      if operation.job_id is distinct from p_job_id or operation.amount_usd is distinct from amount
        then raise invalid_parameter_value; end if;
    else
      case p_action
        when 'reconcile' then
          if budget.dispatch_status = 'unreconciled' and amount is null then raise invalid_parameter_value; end if;
          update private.ai_budgets
            set prior_usd = prior_usd + coalesce(amount, 0), dispatch_status = 'enabled'
            where id = budget.id returning * into budget;
        when 'resolve' then
          update private.ai_calls set actual_usd = amount, settled_at = clock_timestamp()
            where job_id = p_job_id and budget_id = budget.id and actual_usd is null;
          if not found then raise no_data_found; end if;
          if exists (select 1 from private.ai_calls where job_id = p_job_id and amount > reserved_usd) then
            update private.ai_budgets set dispatch_status = 'estimate_exceeded'
              where id = budget.id returning * into budget;
          end if;
        when 'demo' then
          update private.ai_budgets set phase = 'demo' where id = budget.id returning * into budget;
      end case;
      insert into private.ai_spending_operations (budget_id, evidence, action, actor_id, job_id, amount_usd)
        values (budget.id, evidence_ref, p_action, actor, p_job_id, amount);
    end if;
  end if;

  return jsonb_build_object(
    'phase', budget.phase, 'dispatch_status', budget.dispatch_status,
    'available_usd', private.ai_available_usd(budget)::text, 'prior_usd', budget.prior_usd::text,
    'open_reservations', coalesce((
      select jsonb_agg(jsonb_build_object('job_id', job_id, 'phase', phase, 'reserved_usd', reserved_usd::text)
        order by may_have_dispatched_at)
      from private.ai_calls where budget_id = budget.id and actual_usd is null
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.operate_ai_spending(text, text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.operate_ai_spending(text, text, uuid, text) to authenticated;

create function public.claim_paid_job(p_job_id uuid)
returns public.processing_jobs language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs;
  checked_at timestamptz;
  active_limit interval;
  elapsed interval;
begin
  select * into job from public.processing_jobs where id = p_job_id and ai_budget_id is not null for update;
  if not found or job.state in ('succeeded', 'failed') then return null; end if;
  checked_at := clock_timestamp();
  if job.state = 'running' and job.claim_expires_at > checked_at then return null; end if;
  active_limit := case when job.kind in ('course_draft', 'assessment_draft')
    then interval '2 minutes' else job.deadline_at - job.accepted_at end;
  elapsed := job.active_time + coalesce(job.claim_expires_at - job.execution_started_at, interval '0');
  if checked_at >= job.deadline_at or elapsed >= active_limit then
    update public.processing_jobs set state = 'failed', failure_code = 'timed_out',
      finished_at = checked_at, execution_token = null, claim_expires_at = null, execution_started_at = null,
      active_time = least(elapsed, active_limit) where id = p_job_id;
    return null;
  end if;

  update public.processing_jobs set state = 'running', execution_token = gen_random_uuid(),
    started_at = coalesce(started_at, checked_at), execution_started_at = checked_at, active_time = elapsed,
    claim_expires_at = least(checked_at + interval '30 seconds', deadline_at, checked_at + active_limit - elapsed)
    where id = p_job_id returning * into job;
  return job;
end;
$$;

create function public.transition_paid_job(p_job_id uuid, p_claim_token uuid, p_outcome text, p_failure text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs;
  checked_at timestamptz;
  elapsed interval;
  active_limit interval;
begin
  select * into job from public.processing_jobs where id = p_job_id and ai_budget_id is not null for update;
  checked_at := clock_timestamp();
  if not found or job.state <> 'running' or job.execution_token is distinct from p_claim_token
    or checked_at >= job.claim_expires_at or checked_at >= job.deadline_at then return false; end if;

  active_limit := case when job.kind in ('course_draft', 'assessment_draft')
    then interval '2 minutes' else job.deadline_at - job.accepted_at end;
  elapsed := job.active_time + (checked_at - job.execution_started_at);
  if p_outcome is null and p_failure is null then
    update public.processing_jobs set claim_expires_at =
      least(checked_at + interval '30 seconds', deadline_at, checked_at + active_limit - elapsed)
      where id = p_job_id;
    return true;
  end if;
  if not coalesce((p_outcome = 'succeeded' and p_failure is null)
    or (p_outcome = 'failed' and p_failure is not null), false) then raise invalid_parameter_value; end if;
  update public.processing_jobs set state = p_outcome, failure_code = p_failure, finished_at = checked_at,
    active_time = elapsed, execution_token = null, claim_expires_at = null, execution_started_at = null
    where id = p_job_id;
  return true;
end;
$$;

revoke all on function public.claim_paid_job(uuid), public.transition_paid_job(uuid, uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.claim_paid_job(uuid), public.transition_paid_job(uuid, uuid, text, text)
  to service_role;

create or replace function private.extraction_job_status(p_job_id uuid, p_version_id uuid, p_cancel boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  job public.processing_jobs;
  checked_at timestamptz;
  failure text;
begin
  if (p_job_id is null) = (p_version_id is null) or (p_cancel and p_job_id is null) then
    raise exception 'Specify a job or a draft' using errcode = '22023';
  end if;
  select * into job from public.processing_jobs
    where kind = 'document_extraction' and owner_id = actor and (id = p_job_id or live_target_version_id = p_version_id)
    order by accepted_at desc, id desc limit 1 for update;
  if not found then
    if p_job_id is null then return null; end if;
    raise exception 'Import is unavailable' using errcode = '42501';
  end if;
  checked_at := clock_timestamp();
  if job.state in ('queued', 'running') then
    failure := case
      when job.deadline_at <= checked_at or private.extraction_active_time(job, checked_at) >= interval '300 seconds'
        then 'timed_out'
      when p_cancel then 'cancelled'
    end;
    if failure is not null then
      job := private.set_extraction_state(job, checked_at, 'failed', failure, job.non_ai_retry_count);
    end if;
  end if;
  return jsonb_build_object(
    'id', job.id, 'state', job.state, 'failure_code', job.failure_code, 'source_file_id', job.source_file_id,
    'target_version_id', job.target_version_id, 'input_draft_revision', job.input_draft_revision,
    'retry_of_job_id', job.retry_of_job_id, 'accepted_at', job.accepted_at, 'finished_at', job.finished_at,
    'extraction_run_id', (select id from public.extraction_runs where job_id = job.id)
  );
end;
$$;


create or replace function private.start_extraction(
  p_version_id uuid, p_expected_revision integer, p_source_file_id uuid, p_request_key uuid, p_retry_of_job_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  draft public.course_versions;
  previous public.processing_jobs;
  job_id uuid := gen_random_uuid();
  accepted timestamptz;
  delivery bigint;
  owner_limit constant integer := 1;
  project_limit constant integer := 2;
  owner_jobs integer;
  total_jobs integer;
begin
  -- Lock the key before any draft so concurrent repeats never wait while holding a draft lock.
  perform pg_advisory_xact_lock(hashtextextended(actor::text || '/' || p_request_key::text, 5250302));
  -- The committed receipt remains available after the version advances or is deleted.
  select * into previous from public.processing_jobs
    where owner_id = actor and kind = 'document_extraction' and request_key = p_request_key;
  if found then
    if (previous.target_version_id, previous.input_draft_revision, previous.source_file_id, previous.retry_of_job_id)
      is distinct from (p_version_id, p_expected_revision, p_source_file_id, p_retry_of_job_id) then
      raise exception 'Request key already identifies another import' using errcode = 'PT409';
    end if;
    return previous.id;
  end if;
  draft := private.lock_course_draft(p_version_id);
  -- The course lock already held by lock_course_draft serializes admission with moderation.
  if not exists (
    select 1 from public.courses c where c.id = draft.course_id and c.availability in ('draft', 'published')
  ) then raise exception 'Document import is unavailable' using errcode = '42501'; end if;
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if draft.format <> 'text' or not exists (
    select 1 from public.source_files where id = p_source_file_id and owner_id = actor and kind = 'document'
  ) then raise exception 'Document import is unavailable' using errcode = '42501'; end if;
  if p_retry_of_job_id is not null and not exists (
    select 1 from public.processing_jobs
    where id = p_retry_of_job_id and kind = 'document_extraction' and owner_id = actor and source_file_id = p_source_file_id
      and target_version_id = draft.id and state = 'failed'
      and failure_code in ('temporary_failure', 'timed_out', 'stale_draft', 'cancelled')
  ) then raise exception 'Import retry is unavailable' using errcode = '42501'; end if;
  -- Only new admissions take this lock. Claims and retries preserve the number
  -- of admitted jobs, and terminal transitions can only free capacity.
  perform pg_advisory_xact_lock(5250304);
  accepted := clock_timestamp();
  select count(*) filter (where owner_id = actor), count(*)
    into owner_jobs, total_jobs
    from public.processing_jobs
    where kind = 'document_extraction' and state in ('queued', 'running')
      and deadline_at > accepted;
  if owner_jobs >= owner_limit or total_jobs >= project_limit then
    raise exception 'Extraction queue is full' using errcode = 'PT429';
  end if;
  select pgmq.send('authoring', jsonb_build_object('job_id', job_id)) into strict delivery;
  insert into public.processing_jobs (
    id, owner_id, request_key, source_file_id, target_version_id, live_target_version_id, input_draft_revision,
    retry_of_job_id, queue_message_id, accepted_at, deadline_at
  ) values (
    job_id, actor, p_request_key, p_source_file_id, draft.id, draft.id, draft.draft_revision,
    p_retry_of_job_id, delivery, accepted, accepted + interval '600 seconds'
  );
  return job_id;
end;
$$;

-- Keep the same job, deadline and active-time budget. A fresh delivery
-- puts an automatic retry behind work that is already waiting.
