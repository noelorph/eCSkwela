select pgmq.create('course_generation');

insert into private.ai_budgets (scope, simulated, limit_usd, test_limit_usd, dispatch_status)
values ('ecskwela-test-15', true, 5, 2, 'enabled');

create table private.course_generation_requests (
  job_id uuid primary key references public.processing_jobs(id) on delete cascade,
  message_id bigint not null unique,
  retry_of_job_id uuid references public.processing_jobs(id),
  fingerprint bytea not null,
  review jsonb not null,
  types text[] not null
);
alter table private.course_generation_requests enable row level security;
revoke all on private.course_generation_requests from public, anon, authenticated, service_role;

create function private.course_generation_summary(p_job public.processing_jobs)
returns jsonb language sql immutable strict set search_path = '' as $$
  select jsonb_build_object('id', p_job.id, 'state', p_job.state, 'failure_code', p_job.failure_code);
$$;

create function private.admit_course_generation(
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
    (select id from private.ai_budgets where scope = 'ecskwela-test-15'), 'test', case when retry_source = source_id then retry_id end)
  returning * into job;
  select pgmq.send('course_generation', jsonb_build_object('job_id', job.id)) into strict delivery;
  insert into private.course_generation_requests(job_id, message_id, retry_of_job_id, fingerprint, review, types)
    values (job.id, delivery, retry_id, fingerprint, review, preference.types);
  return jsonb_build_object('job', private.course_generation_summary(job), 'review', review);
end;
$$;

create function public.admit_course_generation(
  p_version_id uuid, p_draft_revision integer, p_run_id uuid, p_review_revision integer,
  p_corrections jsonb, p_additions jsonb, p_preference_revision integer, p_request_key uuid
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.admit_course_generation($1,$2,$3,$4,$5,$6,$7,$8);
$$;

create function private.course_generation_status(p_version_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions := private.lock_course_draft(p_version_id);
  job public.processing_jobs;
begin
  select j.* into job from public.processing_jobs j join private.course_generation_requests r on r.job_id = j.id
    where j.live_target_version_id = draft.id order by j.accepted_at desc, j.id desc limit 1 for update of j;
  if not found then return null; end if;
  if job.state in ('queued', 'running') and (job.deadline_at <= clock_timestamp() or (
    job.claim_expires_at <= clock_timestamp()
    and job.active_time + (job.claim_expires_at - job.execution_started_at) >= interval '2 minutes'
  )) then
    update public.processing_jobs set state = 'failed', failure_code = 'timed_out', finished_at = clock_timestamp(),
      execution_started_at = null, execution_token = null, claim_expires_at = null
    where id = job.id returning * into job;
  end if;
  return private.course_generation_summary(job);
end;
$$;

create function public.course_generation_status(p_version_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.course_generation_status($1);
$$;

revoke all on function private.course_generation_summary(public.processing_jobs),
  private.admit_course_generation(uuid,integer,uuid,integer,jsonb,jsonb,integer,uuid),
  public.admit_course_generation(uuid,integer,uuid,integer,jsonb,jsonb,integer,uuid),
  private.course_generation_status(uuid), public.course_generation_status(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.admit_course_generation(uuid,integer,uuid,integer,jsonb,jsonb,integer,uuid),
  public.admit_course_generation(uuid,integer,uuid,integer,jsonb,jsonb,integer,uuid),
  private.course_generation_status(uuid), public.course_generation_status(uuid) to authenticated;
