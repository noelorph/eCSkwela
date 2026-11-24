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
  accepted := clock_timestamp();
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

create or replace function private.extraction_authority_failure(p_job public.processing_jobs)
returns text language plpgsql set search_path = '' as $$
declare
  target_course_id uuid;
  course_availability text;
begin
  perform 1 from private.account_access where profile_id = p_job.owner_id and role = 'professor'
    and approval_status = 'approved' and account_status = 'active' for share;
  if not found then return 'access_lost'; end if;

  -- Follow the authoring lock order and hold the course lock through the job transition.
  select c.id, c.availability into target_course_id, course_availability
  from public.courses c
  where c.professor_id = p_job.owner_id and c.id = (
    select v.course_id from public.course_versions v where v.id = p_job.live_target_version_id
  ) for share of c;
  if not found then return 'stale_draft'; end if;
  if course_availability not in ('draft', 'published') then return 'access_lost'; end if;

  perform 1 from public.course_versions v
    where v.id = p_job.live_target_version_id and v.course_id = target_course_id
      and v.published_at is null and v.format = 'text' and v.draft_revision = p_job.input_draft_revision
    for share of v;
  if not found then return 'stale_draft'; end if;
  return null;
end;
$$;
