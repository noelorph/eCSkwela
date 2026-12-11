create index processing_jobs_extraction_admission_idx
  on public.processing_jobs (deadline_at, owner_id)
  where kind = 'document_extraction' and state in ('queued', 'running');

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
    where id = p_retry_of_job_id and owner_id = actor and source_file_id = p_source_file_id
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
create function private.requeue_extraction(p_job public.processing_jobs, p_at timestamptz)
returns void language plpgsql set search_path = '' as $$
declare
  delivery bigint;
begin
  select pgmq.send('authoring', jsonb_build_object('job_id', p_job.id)) into strict delivery;
  perform private.set_extraction_state(p_job, p_at, 'queued', null, 1);
  update public.processing_jobs set queue_message_id = delivery where id = p_job.id;
  perform pgmq.delete('authoring', p_job.queue_message_id);
end;
$$;

revoke all on function private.requeue_extraction(public.processing_jobs, timestamptz)
  from public, anon, authenticated, service_role;

create or replace function public.claim_extraction_job()
returns public.processing_jobs language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs;
  delivery record;
  checked_at timestamptz;
  failure text;
begin
  perform pg_advisory_xact_lock(5250301);
  select * into job from public.processing_jobs where state = 'running';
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
  select * into job from public.processing_jobs where queue_message_id = delivery.msg_id
    and delivery.message = jsonb_build_object('job_id', id);
  if not found then
    raise exception 'Authoring delivery lacks a canonical job' using errcode = '23514';
  end if;
  failure := private.extraction_authority_failure(job);
  select * into job from public.processing_jobs where queue_message_id = delivery.msg_id for update;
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
  select * into job from public.processing_jobs where id = p_job_id;
  if not found then return false; end if;
  failure := private.extraction_authority_failure(job);
  select * into job from public.processing_jobs where id = p_job_id for update;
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
