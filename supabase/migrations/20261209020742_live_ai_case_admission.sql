create table private.ai_live_permits (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('course_draft', 'recommendation')),
  owner_id uuid not null,
  target_id uuid not null,
  input_digest text not null check (input_digest ~ '^[a-f0-9]{64}$'),
  approval_reference text not null unique check (length(btrim(approval_reference)) between 1 and 200),
  consumed_job_id uuid unique references private.ai_calls(job_id),
  replacement_of uuid unique references private.ai_live_permits(id),
  created_at timestamptz not null default clock_timestamp()
);
create unique index ai_live_one_open_permit
  on private.ai_live_permits (kind, owner_id, target_id) where consumed_job_id is null;
alter table private.ai_live_permits enable row level security;
revoke all on private.ai_live_permits from public, anon, authenticated, service_role;

create function private.select_rehearsal_budget(p_kind text, p_owner uuid, p_target uuid, p_default uuid)
returns uuid language sql stable set search_path = '' as $$
  select case when exists (
    select 1 from private.ai_live_permits
    where kind = p_kind and owner_id = p_owner and target_id = p_target
  ) then (select id from private.ai_budgets where scope = 'real' and not simulated) else p_default end
$$;

create function private.processing_job_dispatch_mode(p_budget_id uuid)
returns text language sql stable set search_path = '' as $$
  select case when simulated then 'simulated' else 'live' end
  from private.ai_budgets where id = p_budget_id
$$;

create function private.rehearsal_input_digest(p_input jsonb)
returns text language sql immutable strict set search_path = '' as $$
  select encode(sha256(convert_to(p_input::text, 'UTF8')), 'hex')
$$;

-- Only workflow reservations may call this after rechecking current source or evidence.
create function private.reserve_live_ai_dispatch(
  p_job_id uuid, p_claim_token uuid, p_digest text, p_input integer, p_output integer,
  p_pricing jsonb, p_input_digest text
) returns text language plpgsql set search_path = '' as $$
declare
  budget private.ai_budgets;
  job public.processing_jobs;
  permit_id uuid;
  maximum numeric;
  checked_at timestamptz;
begin
  select b.* into budget from private.ai_budgets b
    join public.processing_jobs j on j.ai_budget_id = b.id
    where j.id = p_job_id and b.scope = 'real' and not b.simulated for update of b;
  if not found then return 'dispatch_disabled'; end if;

  select * into job from public.processing_jobs where id = p_job_id for update;
  checked_at := clock_timestamp();
  if not found or job.ai_budget_id is distinct from budget.id or job.state <> 'running'
    or job.execution_token is distinct from p_claim_token or job.claim_expires_at <= checked_at
    or job.deadline_at <= checked_at then return 'claim_expired'; end if;

  if exists (select 1 from private.ai_calls where job_id = job.id) then return 'already_reserved'; end if;
  if budget.dispatch_status <> 'enabled' or budget.phase <> 'test' or job.ai_phase <> 'test'
    or job.kind not in ('course_draft', 'recommendation') then return 'dispatch_disabled'; end if;

  select id into permit_id from private.ai_live_permits
    where kind = job.kind and owner_id = job.owner_id and target_id = job.target_version_id
      and consumed_job_id is null and input_digest = p_input_digest
      and created_at <= job.accepted_at for update;
  if not found then return 'dispatch_disabled'; end if;

  if p_input is null or p_output is null or p_input <= 0 or p_output <= 0
    or (job.kind = 'recommendation' and (p_input > 24000 or p_output > 6000))
    or (job.kind = 'course_draft' and (p_input > 48000 or p_output > 12000))
    or coalesce(p_digest, '') !~ '^[a-f0-9]{64}$'
    or p_pricing is distinct from '{
      "model":"gpt-6-luna","version":"luna-standard-global-2026-12-09",
      "context":"standard-global-30m","verifiedOn":"2026-12-09",
      "reference":"https://developers.openai.com/api/docs/models/gpt-6-luna#pricing",
      "inputUsdPerMillion":"0.10","cachedInputUsdPerMillion":"0.01",
      "cacheWriteUsdPerMillion":"0.125","outputUsdPerMillion":"0.50"
    }'::jsonb then raise invalid_parameter_value; end if;

  maximum := private.ai_reservation_price(p_pricing, p_input, p_output);
  if maximum > private.ai_available_usd(budget) then return 'insufficient_funds'; end if;
  if job.claim_expires_at <= clock_timestamp() or job.deadline_at <= clock_timestamp()
    then return 'claim_expired'; end if;

  insert into private.ai_calls (job_id, budget_id, phase, request_digest, input_tokens, output_cap, pricing, reserved_usd)
    values (job.id, budget.id, job.ai_phase, p_digest, p_input, p_output, p_pricing, maximum);
  update private.ai_live_permits set consumed_job_id = job.id where id = permit_id;
  return 'granted';
end;
$$;

revoke all on function private.select_rehearsal_budget(text,uuid,uuid,uuid),
  private.processing_job_dispatch_mode(uuid), private.rehearsal_input_digest(jsonb),
  private.reserve_live_ai_dispatch(uuid,uuid,text,integer,integer,jsonb,text)
  from public, anon, authenticated, service_role;


create or replace function private.admit_course_generation(
  p_version_id uuid, p_draft_revision integer, p_run_id uuid, p_review_revision integer,
  p_corrections jsonb, p_additions jsonb, p_preference_revision integer, p_request_key uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  fingerprint bytea := sha256(convert_to(jsonb_build_array(p_version_id, p_draft_revision, p_run_id,
    p_review_revision, p_corrections, p_additions, p_preference_revision)::text, 'UTF8'));
  draft public.course_versions;
  preference private.course_generation_preferences;
  job public.processing_jobs;
  previous private.course_generation_requests;
  review jsonb;
  accepted timestamptz;
  delivery bigint;
  source_id uuid;
  retry_id uuid;
  retry_source uuid;
begin
  if p_request_key is null then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || '/' || p_request_key::text, 5250215));
  draft := private.lock_course_draft(p_version_id);

  select * into job from public.processing_jobs
    where owner_id = actor and kind = 'course_draft' and request_key = p_request_key;
  if found then
    select * into strict previous from private.course_generation_requests where job_id = job.id;
    if previous.fingerprint is distinct from fingerprint then raise sqlstate 'PT409'; end if;
    return jsonb_build_object('job', private.course_generation_summary(job), 'review', previous.review);
  end if;

  if not exists (
    select 1 from public.processing_jobs j join public.extraction_runs r on r.job_id = j.id
      where r.id = p_run_id and j.live_target_version_id = draft.id and j.owner_id = actor
  ) then raise insufficient_privilege; end if;
  select * into preference from private.course_generation_preferences where version_id = draft.id;
  if not found or preference.revision is distinct from p_preference_revision
    or cardinality(preference.types) = 0 then raise sqlstate 'PT409'; end if;

  update public.processing_jobs set state = 'failed', failure_code = 'timed_out', finished_at = clock_timestamp(),
    execution_started_at = null, execution_token = null, claim_expires_at = null
  where live_target_version_id = draft.id and kind = 'course_draft' and state in ('queued', 'running')
    and (deadline_at <= clock_timestamp() or (
      claim_expires_at <= clock_timestamp()
      and active_time + (claim_expires_at - execution_started_at) >= interval '2 minutes'
    ));
  if exists (select 1 from public.processing_jobs
    where live_target_version_id = draft.id and kind = 'course_draft' and state in ('queued', 'running')
  ) then raise sqlstate 'PT409'; end if;

  review := private.manage_extraction_review(p_run_id, p_draft_revision, p_review_revision,
    p_corrections, p_additions, 'generate');
  source_id := (review ->> 'source_file_id')::uuid;
  select id, source_file_id into retry_id, retry_source from public.processing_jobs
    where live_target_version_id = draft.id and kind = 'course_draft' and owner_id = actor and state = 'failed'
    order by accepted_at desc, id desc limit 1;
  accepted := clock_timestamp();
  insert into public.processing_jobs(owner_id, kind, request_key, source_file_id, target_version_id,
    live_target_version_id, input_draft_revision, accepted_at, deadline_at, ai_budget_id, ai_phase, retry_of_job_id)
  values (actor, 'course_draft', p_request_key, source_id, draft.id, draft.id, p_draft_revision,
    accepted, accepted + interval '10 minutes',
    private.select_rehearsal_budget('course_draft', actor, draft.id,
      (select id from private.ai_budgets where scope = 'ecskwela-test-15')), 'test', case when retry_source = source_id then retry_id end)
  returning * into job;
  select pgmq.send('course_generation', jsonb_build_object('job_id', job.id)) into strict delivery;
  insert into private.course_generation_requests(job_id, message_id, retry_of_job_id, fingerprint, review, types)
    values (job.id, delivery, retry_id, fingerprint, review, preference.types);
  return jsonb_build_object('job', private.course_generation_summary(job), 'review', review);
end;
$$;

create or replace function public.operate_path_workspace(p_student_id uuid, p_session_id uuid, p_operation text, p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  path private.learning_paths;
  latest private.path_revisions;
  prior_turn private.path_turns;
  job public.processing_jobs;
  budget private.ai_budgets;
  turn_id uuid;
  job_id uuid;
  retry_id uuid;
  selected_revision_id uuid := (p_input->>'displayedRevisionId')::uuid;
  selected_course_id uuid := (p_input->>'courseId')::uuid;
  key uuid := (p_input->>'requestKey')::uuid;
  turn_body text := btrim(p_input->>'text');
  goal text;
  reply text;
  outcome text := 'answered';
  result jsonb;
  evidence jsonb;
  context jsonb;
  admitted_at timestamptz;
  refresher boolean;
  spec_id uuid;
begin
  if not private.path_student_session(p_student_id, p_session_id) then
    return '{"status":"access_denied"}';
  end if;

  if p_operation = 'index' then
    return jsonb_build_object('status', 'ready', 'value', jsonb_build_object(
      'saved', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'updatedAt', p.updated_at)
          order by p.updated_at desc, p.id)
        from private.learning_paths p where p.student_id = p_student_id
          and p.deleted_at is null and p.archived_at is null and p.accepted_revision_id is not null
      ), '[]'::jsonb),
      'latestPreview', (
        select jsonb_build_object('id', p.id, 'title', p.title, 'updatedAt', p.updated_at)
        from private.learning_paths p where p.student_id = p_student_id
          and p.deleted_at is null and p.archived_at is null and p.accepted_revision_id is null
        order by p.updated_at desc, p.id limit 1
      )
    ));
  end if;

  if p_operation = 'create' then
    insert into private.learning_paths (student_id, request_key) values (p_student_id, key)
      on conflict (student_id, request_key) do nothing;
    select * into strict path from private.learning_paths p where p.student_id = p_student_id and p.request_key = key;
    if path.deleted_at is not null or path.archived_at is not null then return '{"status":"conflict"}'; end if;
    return jsonb_build_object('status', 'created', 'pathId', path.id);
  end if;

  if p_operation in ('read', 'job') then
    select * into path from private.learning_paths p where p.id = (p_input->>'pathId')::uuid
      and p.student_id = p_student_id and p.deleted_at is null and p.archived_at is null;
  else
    select * into path from private.learning_paths p where p.id = (p_input->>'pathId')::uuid
      and p.student_id = p_student_id and p.deleted_at is null and p.archived_at is null for update;
  end if;
  if not found then return '{"status":"not_found"}'; end if;
  if not private.path_student_session(p_student_id, p_session_id) then return '{"status":"access_denied"}'; end if;

  select * into latest from private.path_revisions r where r.path_id = path.id order by r.revision_number desc limit 1;

  if p_operation = 'read' then
    return jsonb_build_object('status', 'ready', 'value', jsonb_build_object(
      'id', path.id, 'title', path.title, 'accepted', private.path_revision_view(path.accepted_revision_id, p_student_id),
      'latest', private.path_revision_view(latest.id, p_student_id),
      'turns', coalesce((
        select jsonb_agg(jsonb_build_object('id', t.id, 'role', t.role, 'text', t.body, 'revisionId', t.revision_id)
          order by t.ordinal)
        from private.path_turns t where t.path_id = path.id
      ), '[]'::jsonb),
      'diagnosticRequired', coalesce((
        select (t.request_result->>'status') = 'diagnostic_required'
        from private.path_turns t where t.path_id = path.id
          and t.request_result->>'status' in ('queued', 'diagnostic_required')
        order by t.ordinal desc limit 1
      ), false),
      'latestJob', (
        select private.path_job_outcome(j, r.outcome_message) || jsonb_build_object('jobId', j.id, 'requestText', t.body)
        from private.recommendation_requests r
        join public.processing_jobs j on j.id = r.job_id
        join private.path_turns t on t.id = r.turn_id
        where r.path_id = path.id order by t.ordinal desc limit 1
      )
    ));
  end if;

  if p_operation = 'job' then
    select j.* into job from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
    where r.path_id = path.id and r.job_id = (p_input->>'jobId')::uuid;
    if not found then return '{"status":"not_found"}'; end if;
    select r.outcome_message into reply from private.recommendation_requests r where r.job_id = job.id;
    return private.path_job_outcome(job, reply);
  end if;

  if p_operation = 'delete' then
    update private.learning_paths set deleted_at = clock_timestamp(), updated_at = clock_timestamp() where id = path.id;
    return '{"status":"deleted"}';
  end if;

  if p_operation = 'accept' then
    selected_revision_id := (p_input->>'revisionId')::uuid;
    if path.accepted_revision_id = selected_revision_id then return '{"status":"accepted"}'; end if;
    if path.accepted_revision_id is distinct from (p_input->>'expectedAcceptedRevisionId')::uuid
      or latest.id is distinct from selected_revision_id then
      return '{"status":"conflict","message":"The path changed. Reload it before accepting a preview."}';
    end if;
    if not private.path_catalogue_matches(p_student_id, latest.specialisation_id, latest.catalogue_context,
      array(select n.course_id from private.path_nodes n where n.revision_id = latest.id)) then
      return '{"status":"stale","message":"A course version, prerequisite, or its availability changed. Request a fresh preview."}';
    end if;
    if not private.path_student_session(p_student_id, p_session_id) then return '{"status":"access_denied"}'; end if;
    update private.path_revisions set accepted_at = coalesce(accepted_at, clock_timestamp()) where id = selected_revision_id;
    update private.learning_paths set accepted_revision_id = selected_revision_id, updated_at = clock_timestamp()
      where id = path.id;
    return '{"status":"accepted"}';
  end if;

  if p_operation <> 'turn' or turn_body is null or length(turn_body) not between 1 and 2000 or key is null then
    return '{"status":"invalid"}';
  end if;
  select * into prior_turn from private.path_turns t where t.path_id = path.id and t.request_key = key;
  if found then
    if prior_turn.request_input is distinct from p_input then return '{"status":"conflict"}'; end if;
    return prior_turn.request_result;
  end if;
  if selected_revision_id is not null and selected_revision_id is distinct from latest.id
    and selected_revision_id is distinct from path.accepted_revision_id then return '{"status":"conflict"}'; end if;
  if selected_course_id is not null and selected_revision_id is null then return '{"status":"invalid"}'; end if;

  if p_input->>'retryJobId' is not null then
    select r.job_id into retry_id from private.recommendation_requests r
      join public.processing_jobs j on j.id = r.job_id
      join private.path_turns t on t.id = r.turn_id
    where r.path_id = path.id and r.job_id = (p_input->>'retryJobId')::uuid and t.body = turn_body
      and (j.state = 'failed' or (j.state in ('queued', 'running') and j.deadline_at <= clock_timestamp()));
    if not found or selected_course_id is not null then
      return '{"status":"conflict","message":"The preview has changed. Reload it before retrying."}';
    end if;
  end if;

  refresher := turn_body ~* '(refresher|refresh|practi[sc]e (again|foundations)|revisit foundations)';
  -- shortcut: this mock understands the reviewed Data Science focus and a small set of follow-ups.
  select s.slug into goal from public.specialisations s
    where lower(replace(turn_body, '-', ' ')) like '%' || replace(s.slug, '-', ' ') || '%'
    order by length(s.slug) desc, s.slug limit 1;

  if selected_course_id is not null then
    select 'Mock AI: ' || n.reason into reply from private.path_nodes n where n.revision_id = selected_revision_id and n.course_id = selected_course_id;
    if not found then return '{"status":"not_found"}'; end if;
  elsif retry_id is null and selected_revision_id is not null and turn_body ~* '\m(why|explain|reason|what about|how come)\M' then
    select 'Mock AI: ' || n.reason into reply from private.path_nodes n join public.course_versions v on v.id = n.course_version_id
      where n.revision_id = selected_revision_id and strpos(lower(turn_body), lower(v.title)) > 0
      order by n.position limit 1;
    if reply is null then select r.explanation into reply from private.path_revisions r where r.id = selected_revision_id; end if;
  elsif retry_id is null and goal is not null and goal <> 'data-science' then
    reply := 'Mock AI: The reviewed catalogue example covers Data Science. This mock cannot produce a path for that goal.';
  elsif retry_id is not null or goal = 'data-science' or turn_body ~* '(data analys[ie]s|exploratory data)' or
    ((latest.id is not null or path.title = 'Data Science') and
      (refresher or turn_body ~* '(new preview|fresh preview|recommend again|try again|regenerate|update my path|generate a preview)')) then
    perform pg_advisory_xact_lock(hashtextextended(p_student_id::text, 5250202));
    if exists (
      select 1 from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
      where r.path_id = path.id and j.state in ('queued', 'running') and j.deadline_at > clock_timestamp()
    ) or exists (
      select 1 from public.processing_jobs j where j.owner_id = p_student_id and j.kind = 'recommendation'
        and j.request_key = key
    ) then return '{"status":"conflict","message":"A recommendation request is already in progress or used this key."}'; end if;

    evidence := public.read_recommendation_evidence(p_student_id, p_session_id);
    if evidence->>'status' = 'diagnostic_required' then
      outcome := 'diagnostic_required';
      reply := 'Complete the diagnostic to request a personalised preview. You can continue browsing and studying courses.';
    elsif evidence->>'status' <> 'ready' then
      return '{"status":"access_denied"}';
    else
      select id into strict spec_id from public.specialisations where slug = 'data-science';
      context := jsonb_build_object('specialisationId', spec_id,
        'courses', private.path_catalogue(p_student_id, spec_id),
        'evidence', private.path_context_evidence(evidence->'snapshot', p_student_id));
      select * into budget from private.ai_budgets where id = private.select_rehearsal_budget(
        'recommendation', p_student_id, path.id, '2c40b937-e77e-4736-8b0c-d36dbf62ea7b');
      if not found then return '{"status":"unavailable"}'; end if;
      job_id := gen_random_uuid();
      result := jsonb_build_object('status', 'queued', 'jobId', job_id);
    end if;
    path.title := 'Data Science';
  else
    reply := 'Mock AI: Which computer science specialisation would you like to explore? You can try the reviewed Data Science example.';
  end if;

  if job_id is null then result := jsonb_build_object('status', outcome, 'message', reply); end if;
  insert into private.path_turns (path_id, revision_id, role, body, request_key, request_input, request_result)
    values (path.id, selected_revision_id, 'student', turn_body, key, p_input, result) returning id into turn_id;
  update private.learning_paths set title = path.title, updated_at = clock_timestamp() where id = path.id;
  if job_id is null then
    insert into private.path_turns (path_id, revision_id, role, body)
      values (path.id, selected_revision_id, 'assistant', reply);
  else
    admitted_at := clock_timestamp();
    insert into public.processing_jobs (id, owner_id, kind, request_key, target_version_id, ai_budget_id,
      ai_phase, accepted_at, deadline_at, retry_of_job_id)
    values (job_id, p_student_id, 'recommendation', key, path.id, budget.id, budget.phase,
      admitted_at, admitted_at + interval '60 seconds', retry_id);
    insert into private.recommendation_requests (job_id, path_id, turn_id, session_id, queue_message_id,
      expected_latest_id, expected_accepted_id, evidence_snapshot, context, refresher)
    values (job_id, path.id, turn_id, p_session_id,
      pgmq.send('recommendation', jsonb_build_object('job_id', job_id)),
      latest.id, path.accepted_revision_id, evidence->'snapshot', context, refresher);
  end if;
  return result;
end;
$$;

create or replace function public.claim_course_generation()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  delivery record;
  job public.processing_jobs;
begin
  perform pg_advisory_xact_lock(5250301);
  if exists (select 1 from public.processing_jobs where state = 'running'
    and kind in ('course_draft', 'document_extraction') and claim_expires_at > clock_timestamp())
  then return null; end if;

  select * into delivery from pgmq.read('course_generation', 30, 1);
  if not found then return null; end if;
  select j.* into job from public.processing_jobs j
    join private.course_generation_requests r on r.job_id = j.id
    where r.message_id = delivery.msg_id and delivery.message = jsonb_build_object('job_id', j.id);
  if not found then
    -- A duplicate or orphan delivery can never claim a canonical job.
    perform pgmq.delete('course_generation', delivery.msg_id);
    return null;
  end if;

  job := public.claim_paid_job(job.id);
  if job.id is null then
    if exists (select 1 from public.processing_jobs j join private.course_generation_requests r on r.job_id = j.id
      where r.message_id = delivery.msg_id and j.state in ('succeeded', 'failed'))
    then perform pgmq.delete('course_generation', delivery.msg_id); end if;
    return null;
  end if;
  return jsonb_build_object('id', job.id, 'execution_token', job.execution_token, 'kind', job.kind,
    'dispatch_mode', private.processing_job_dispatch_mode(job.ai_budget_id),
    'claim_expires_at', job.claim_expires_at, 'deadline_at', job.deadline_at,
    'active_deadline_at', least(job.deadline_at, job.execution_started_at + interval '2 minutes' - job.active_time));
end;
$$;

create or replace function public.claim_recommendation_job()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  delivery record;
  request private.recommendation_requests;
  job public.processing_jobs;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('recommendation worker slot', 5250202)) then return null; end if;

  for request in
    select r.* from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
    where j.state in ('queued', 'running') and j.deadline_at <= clock_timestamp()
    order by j.deadline_at limit 20
  loop
    perform public.claim_paid_job(request.job_id);
    perform pgmq.delete('recommendation', request.queue_message_id);
  end loop;

  select r.* into request from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
    where j.state = 'running' order by j.accepted_at limit 1;
  if not found then
    select * into delivery from pgmq.read('recommendation', 30, 1);
    if not found then return null; end if;
    select * into request from private.recommendation_requests r where r.queue_message_id = delivery.msg_id
      and r.job_id::text = delivery.message->>'job_id';
    if not found then
      perform pgmq.delete('recommendation', delivery.msg_id);
      return null;
    end if;
  end if;

  select * into job from public.claim_paid_job(request.job_id);
  if job.id is null then
    if exists (select 1 from public.processing_jobs j where j.id = request.job_id and j.state in ('succeeded', 'failed')) then
      perform pgmq.delete('recommendation', request.queue_message_id);
    end if;
    return null;
  end if;
  return jsonb_build_object('id', job.id, 'kind', job.kind, 'execution_token', job.execution_token,
    'dispatch_mode', private.processing_job_dispatch_mode(job.ai_budget_id),
    'claim_expires_at', job.claim_expires_at, 'deadline_at', job.deadline_at,
    'context', request.context, 'refresher', request.refresher);
end;
$$;

create or replace function public.reserve_course_generation(
  p_job_id uuid, p_claim_token uuid, p_digest text, p_input integer, p_output integer,
  p_pricing jsonb, p_mode text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs := private.require_course_generation_claim(p_job_id, p_claim_token);
  request private.course_generation_requests;
  failure text;
begin
  if job.id is null then return 'claim_expired'; end if;
  select * into strict request from private.course_generation_requests where job_id = job.id;
  failure := private.course_generation_guard(job, request.review);
  if failure is not null then return failure; end if;
  if p_mode = 'live' then
    return private.reserve_live_ai_dispatch(p_job_id, p_claim_token, p_digest, p_input, p_output, p_pricing,
      private.rehearsal_input_digest(jsonb_build_array(
        request.review->'id', request.review->'review_revision', job.input_draft_revision, request.types
      )));
  end if;
  return public.reserve_ai_dispatch(p_job_id, p_claim_token, p_digest, p_input, p_output, p_pricing, p_mode);
end;
$$;

create or replace function public.reserve_recommendation_dispatch(
  p_job_id uuid, p_claim_token uuid, p_digest text, p_input integer, p_output integer,
  p_pricing jsonb, p_mode text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  request private.recommendation_requests;
  job public.processing_jobs;
  evidence jsonb;
  live_context jsonb;
  failure text;
begin
  select * into request from private.recommendation_requests where job_id = p_job_id;
  if not found then return 'claim_expired'; end if;
  failure := private.recommendation_request_failure(request);
  if failure is not null then return failure; end if;
  if p_mode = 'live' then
    select * into job from public.processing_jobs where id = p_job_id and kind = 'recommendation';
    if not found or job.target_version_id <> request.path_id then return 'claim_expired'; end if;
    evidence := public.read_recommendation_evidence(job.owner_id, request.session_id);
    if evidence->>'status' is distinct from 'ready' then return 'access_lost'; end if;
    live_context := private.path_context_evidence(evidence->'snapshot', job.owner_id);
    if evidence->'snapshot'->'entries' is distinct from request.evidence_snapshot->'entries'
      or live_context is distinct from request.context->'evidence'
    then return 'stale_draft'; end if;
    return private.reserve_live_ai_dispatch(p_job_id, p_claim_token, p_digest, p_input, p_output, p_pricing,
      private.rehearsal_input_digest(jsonb_build_array(
        request.evidence_snapshot->'entries', request.context, request.refresher
      )));
  end if;
  return public.reserve_ai_dispatch(p_job_id, p_claim_token, p_digest, p_input, p_output, p_pricing, p_mode);
end;
$$;

-- The trusted release operator must independently establish that the request never reached OpenAI.
create function private.rearm_unsent_live_permit(p_job_id uuid, p_evidence text)
returns void language plpgsql set search_path = '' as $$
declare
  budget_id uuid;
  job public.processing_jobs;
  permit private.ai_live_permits;
  call private.ai_calls;
  existing_reference text;
  evidence_reference text := btrim(p_evidence);
begin
  if evidence_reference is null or length(evidence_reference) not between 1 and 200
    then raise invalid_parameter_value; end if;

  select b.id into strict budget_id from private.ai_budgets b
    join private.ai_calls c on c.budget_id = b.id
    where c.job_id = p_job_id and b.scope = 'real' and not b.simulated for update of b;
  select * into strict job from public.processing_jobs where id = p_job_id for update;
  select * into strict call from private.ai_calls where job_id = p_job_id;
  select * into strict permit from private.ai_live_permits where consumed_job_id = p_job_id for update;

  select approval_reference into existing_reference from private.ai_live_permits where replacement_of = permit.id;
  if found then
    if existing_reference <> evidence_reference then raise invalid_parameter_value; end if;
    return;
  end if;

  if job.state <> 'failed' or job.ai_budget_id is distinct from budget_id or call.phase <> 'test'
    or call.actual_input_tokens is not null or call.actual_output_tokens is not null
    or call.provider_request_id is not null or call.provider_response_id is not null
    or coalesce(call.actual_usd, 0) <> 0 then raise invalid_parameter_value; end if;

  update private.ai_calls set actual_usd = 0, settled_at = coalesce(settled_at, clock_timestamp())
    where job_id = p_job_id;
  insert into private.ai_live_permits (kind, owner_id, target_id, input_digest, approval_reference, replacement_of)
    values (permit.kind, permit.owner_id, permit.target_id, permit.input_digest, evidence_reference, permit.id);
end;
$$;

revoke all on function private.rearm_unsent_live_permit(uuid,text)
  from public, anon, authenticated, service_role;
