-- The bucket is provisioned separately through the Storage API.
create extension if not exists pgmq;
select pgmq.create('authoring');
revoke all on schema pgmq from public, anon, authenticated;

create policy phase_03_private_files on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'private-course-files')
  with check (bucket_id <> 'private-course-files');

create table public.source_files (
  id uuid primary key,
  owner_id uuid not null references public.profiles(id),
  kind text not null,
  bucket_id text not null default 'private-course-files' check (bucket_id = 'private-course-files'),
  object_key text not null check (object_key = owner_id::text || '/' || id::text),
  original_filename text not null check (length(btrim(original_filename)) between 1 and 255),
  media_type text not null,
  byte_size integer not null check (byte_size > 0),
  created_at timestamptz not null default now(),
  unique (bucket_id, object_key),
  unique (id, owner_id, kind),
  check (
    (kind = 'document' and byte_size <= 10485760 and media_type in (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ))
    or (kind = 'video' and byte_size <= 26214400 and media_type = 'video/mp4')
    or (kind = 'caption' and byte_size <= 26214400 and media_type = 'text/vtt')
  )
);
create index source_files_owner_idx on public.source_files(owner_id);

create table public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  kind text not null default 'document_extraction' check (kind = 'document_extraction'),
  request_key uuid not null,
  source_file_id uuid not null,
  source_kind text generated always as ('document'::text) stored,
  -- Keep the original identity even if the unreferenced draft is deleted.
  target_version_id uuid not null,
  live_target_version_id uuid references public.course_versions(id) on delete set null,
  input_draft_revision integer not null check (input_draft_revision > 0),
  retry_of_job_id uuid,
  state text not null default 'queued' check (state in ('queued', 'running', 'succeeded', 'failed')),
  queue_message_id bigint not null unique,
  failure_code text check (failure_code in (
    'invalid_input', 'unreadable', 'temporary_failure', 'cancelled', 'stale_draft', 'access_lost', 'timed_out'
  )),
  non_ai_retry_count integer not null default 0 check (non_ai_retry_count between 0 and 1),
  execution_token uuid,
  claim_expires_at timestamptz,
  execution_started_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  accepted_at timestamptz not null,
  deadline_at timestamptz not null,
  active_time interval not null default interval '0 seconds'
    check (active_time between interval '0 seconds' and interval '300 seconds'),
  unique (owner_id, kind, request_key),
  unique (id, source_file_id),
  unique (id, owner_id, kind, source_file_id, target_version_id),
  foreign key (source_file_id, owner_id, source_kind)
    references public.source_files(id, owner_id, kind),
  foreign key (retry_of_job_id, owner_id, kind, source_file_id, target_version_id)
    references public.processing_jobs(id, owner_id, kind, source_file_id, target_version_id),
  check (retry_of_job_id <> id),
  check (live_target_version_id is null or live_target_version_id = target_version_id),
  check (deadline_at = accepted_at + interval '600 seconds'),
  check ((state in ('succeeded', 'failed')) = (finished_at is not null)),
  check ((state = 'failed') = (failure_code is not null)),
  check ((state = 'running' and execution_token is not null and claim_expires_at is not null
    and execution_started_at is not null and started_at is not null)
    or (state <> 'running' and execution_token is null and claim_expires_at is null
      and execution_started_at is null))
);
create unique index processing_jobs_authoring_slot_idx on public.processing_jobs ((1)) where state = 'running';
create index processing_jobs_latest_idx
  on public.processing_jobs(owner_id, target_version_id, accepted_at desc, id desc);
create index processing_jobs_live_target_idx on public.processing_jobs(live_target_version_id);
create index processing_jobs_source_idx on public.processing_jobs(source_file_id);
create index processing_jobs_retry_idx on public.processing_jobs(retry_of_job_id);

create table public.extraction_runs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique,
  source_file_id uuid not null,
  extractor_version text not null check (length(btrim(extractor_version)) between 1 and 200),
  outcome text not null check (outcome in ('succeeded', 'failed')),
  warnings text[] not null default '{}',
  started_at timestamptz not null,
  finished_at timestamptz not null check (finished_at >= started_at),
  review_revision integer not null default 0 check (review_revision >= 0),
  corrected_text jsonb not null default '{}' check (jsonb_typeof(corrected_text) = 'object'),
  confirmed_revision integer,
  confirmed_by uuid references public.profiles(id),
  confirmed_at timestamptz,
  foreign key (job_id, source_file_id) references public.processing_jobs(id, source_file_id),
  check ((confirmed_revision is null and confirmed_by is null and confirmed_at is null)
    or (confirmed_revision is not null and confirmed_revision = review_revision and confirmed_by is not null
      and confirmed_at is not null and outcome = 'succeeded'))
);

create table public.source_segments (
  id uuid primary key default gen_random_uuid(),
  extraction_run_id uuid not null references public.extraction_runs(id),
  position integer not null check (position > 0),
  text text not null,
  page_number integer check (page_number between 1 and 30),
  slide_number integer check (slide_number between 1 and 50),
  method text not null check (method in ('native', 'ocr', 'unreadable')),
  warnings text[] not null default '{}',
  unique (extraction_run_id, position),
  check (page_number is null or slide_number is null)
);

create table public.lesson_source_refs (
  lesson_id uuid not null,
  course_version_id uuid not null,
  source_segment_id uuid not null references public.source_segments(id),
  source_review_revision integer not null check (source_review_revision >= 0),
  -- Retain the exact text used even if a later correction supersedes the confirmation.
  confirmed_text text not null check (btrim(confirmed_text) <> ''),
  confirmed_by uuid not null references public.profiles(id),
  confirmed_at timestamptz not null,
  primary key (lesson_id, source_segment_id),
  foreign key (lesson_id, course_version_id) references public.lessons(id, course_version_id) on delete cascade
);
create index lesson_source_refs_segment_idx on public.lesson_source_refs(source_segment_id);

alter table public.lessons
  add column video_file_id uuid references public.source_files(id),
  add column caption_file_id uuid references public.source_files(id),
  add column transcript_markdown text;
create index lessons_video_file_idx on public.lessons(video_file_id) where video_file_id is not null;
create index lessons_caption_file_idx on public.lessons(caption_file_id) where caption_file_id is not null;

alter table public.source_files enable row level security;
alter table public.processing_jobs enable row level security;
alter table public.extraction_runs enable row level security;
alter table public.source_segments enable row level security;
alter table public.lesson_source_refs enable row level security;

revoke all on public.source_files, public.processing_jobs, public.extraction_runs,
  public.source_segments, public.lesson_source_refs from public, anon, authenticated, service_role;
grant select on public.source_files, public.processing_jobs, public.extraction_runs,
  public.source_segments, public.lesson_source_refs to service_role;

-- Phase 2 lesson reads remain study-entitled. Private object keys live only in source_files.
create function private.check_phase_03_lesson_media() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  version_id uuid := case when tg_op = 'DELETE' then old.course_version_id else new.course_version_id end;
  version_format text;
  published timestamptz;
  owner uuid;
begin
  if tg_op = 'UPDATE' and old.course_version_id is distinct from new.course_version_id then
    raise exception 'Lesson versions cannot change' using errcode = '23514';
  end if;
  select v.format, v.published_at, c.professor_id into version_format, published, owner
    from public.course_versions v join public.courses c on c.id = v.course_id
    where v.id = version_id for update of v;
  if published is not null then
    raise exception 'Published lessons are immutable' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if (new.video_file_id is not null or new.caption_file_id is not null or new.transcript_markdown is not null)
    and version_format is distinct from 'video' then
    raise exception 'Lesson media requires a video version' using errcode = '23514';
  end if;
  if (new.video_file_id is not null and not exists (
      select 1 from public.source_files where id = new.video_file_id and owner_id = owner and kind = 'video'
    )) or (new.caption_file_id is not null and not exists (
      select 1 from public.source_files where id = new.caption_file_id and owner_id = owner and kind = 'caption'
    )) then
    raise exception 'Incorrect lesson media' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger phase_03_lesson_media before insert or update or delete on public.lessons
  for each row execute function private.check_phase_03_lesson_media();

create function private.require_phase_03_publication_media() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.published_at is null and new.published_at is not null and new.format = 'video'
    and (not exists (select 1 from public.lessons where course_version_id = new.id)
      or exists (select 1 from public.lessons where course_version_id = new.id and (
        video_file_id is null or caption_file_id is null or nullif(btrim(transcript_markdown), '') is null
      ))) then
    raise exception 'Complete media and transcript for every video lesson before publishing' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger phase_03_publication_media before update of published_at on public.course_versions
  for each row execute function private.require_phase_03_publication_media();

create function private.check_phase_03_lesson_source() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  version_id uuid := case when tg_op = 'DELETE' then old.course_version_id else new.course_version_id end;
  version_format text;
  published timestamptz;
  owner uuid;
  source_text text;
  source_actor uuid;
  source_time timestamptz;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Replace draft source associations instead of changing them' using errcode = '55000';
  end if;
  select v.format, v.published_at, c.professor_id into version_format, published, owner
    from public.course_versions v join public.courses c on c.id = v.course_id
    where v.id = version_id for update of v;
  if published is not null then
    raise exception 'Published lesson sources are immutable' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  select coalesce(r.corrected_text ->> s.id::text, s.text), r.confirmed_by, r.confirmed_at
    into source_text, source_actor, source_time
    from public.source_segments s join public.extraction_runs r on r.id = s.extraction_run_id
    join public.processing_jobs j on j.id = r.job_id
    join public.course_versions original on original.id = j.live_target_version_id
    join public.course_versions destination on destination.id = version_id
    where s.id = new.source_segment_id and j.owner_id = owner
      and original.course_id = destination.course_id
      and r.confirmed_revision = new.source_review_revision and r.confirmed_by = owner
    for share of r;
  -- A future revision copy must preserve the prior saved snapshot even after corrections.
  if version_format is distinct from 'text' or nullif(btrim(source_text), '') is null then
    raise exception 'Confirmed lesson source is unavailable' using errcode = '23514';
  end if;
  new.confirmed_text := source_text;
  new.confirmed_by := source_actor;
  new.confirmed_at := source_time;
  return new;
end;
$$;

create trigger phase_03_lesson_source before insert or update or delete on public.lesson_source_refs
  for each row execute function private.check_phase_03_lesson_source();

-- The server supplies verified bytes and MIME after Storage API upload. The same file ID
-- and tuple may be replayed after an uncertain response. Never overwrite an object key.
create function public.finalize_source_file(
  p_id uuid, p_owner_id uuid, p_session_id uuid, p_version_id uuid,
  p_kind text, p_original_filename text, p_media_type text, p_byte_size integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  committed public.source_files;
begin
  -- The authenticated route obtains identity and session ID from verified claims.
  perform 1 from private.account_access a
    join auth.sessions s on s.user_id = a.profile_id
    join auth.users u on u.id = a.profile_id
    where a.profile_id = p_owner_id and a.role = 'professor'
      and a.approval_status = 'approved' and a.account_status = 'active'
      and s.id = p_session_id and (s.not_after is null or s.not_after > clock_timestamp())
      and u.email_confirmed_at is not null for share of a, s;
  if not found then raise exception 'Current professor access is required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 5250303));
  if not exists (
    select 1 from storage.objects where bucket_id = 'private-course-files'
      and name = p_owner_id::text || '/' || p_id::text
  ) then raise exception 'Uploaded object is unavailable' using errcode = '23503'; end if;
  select * into committed from public.source_files where id = p_id;
  if found then
    if (committed.owner_id, committed.kind, committed.original_filename, committed.media_type, committed.byte_size)
      is distinct from (p_owner_id, p_kind, p_original_filename, p_media_type, p_byte_size) then
      raise exception 'File identity already has different metadata' using errcode = 'PT409';
    end if;
    return committed.id;
  end if;

  perform 1 from public.courses c where c.professor_id = p_owner_id and c.id = (
    select v.course_id from public.course_versions v where v.id = p_version_id
  ) and c.availability in ('draft', 'published') for share of c;
  if not found then raise exception 'Course draft is unavailable' using errcode = '42501'; end if;
  perform 1 from public.course_versions where id = p_version_id and published_at is null
    and format = case when p_kind = 'document' then 'text' else 'video' end for share;
  if not found then raise exception 'Course draft is unavailable' using errcode = '42501'; end if;
  insert into public.source_files (id, owner_id, kind, object_key, original_filename, media_type, byte_size)
  values (p_id, p_owner_id, p_kind, p_owner_id::text || '/' || p_id::text,
    p_original_filename, p_media_type, p_byte_size);
  return p_id;
end;
$$;

create function private.start_extraction(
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

create function public.start_extraction(
  p_version_id uuid, p_expected_revision integer, p_source_file_id uuid, p_request_key uuid,
  p_retry_of_job_id uuid default null
) returns uuid language sql security invoker set search_path = '' as $$
  select private.start_extraction($1, $2, $3, $4, $5);
$$;

create function private.extraction_active_time(p_job public.processing_jobs, p_at timestamptz)
returns interval language sql immutable set search_path = '' as $$
  select least(interval '300 seconds', p_job.active_time + case when p_job.state = 'running'
    then greatest(interval '0 seconds', least(p_at, p_job.claim_expires_at, p_job.deadline_at)
      - p_job.execution_started_at)
    else interval '0 seconds' end);
$$;

-- Central state write clears the token on every exit from running.
create function private.set_extraction_state(
  p_job public.processing_jobs, p_at timestamptz, p_state text, p_failure text, p_retry_count integer
) returns public.processing_jobs language sql set search_path = '' as $$
  update public.processing_jobs set state = p_state, failure_code = p_failure,
    non_ai_retry_count = p_retry_count, active_time = private.extraction_active_time(p_job, p_at),
    finished_at = case when p_state in ('failed', 'succeeded') then p_at end,
    execution_token = null, claim_expires_at = null, execution_started_at = null
  where id = p_job.id returning *;
$$;

create function private.extraction_job_status(p_job_id uuid, p_version_id uuid, p_cancel boolean)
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
    where owner_id = actor and (id = p_job_id or live_target_version_id = p_version_id)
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

create function public.extraction_job_status(
  p_job_id uuid default null, p_version_id uuid default null, p_cancel boolean default false
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.extraction_job_status($1, $2, $3);
$$;

-- Workers have no browser session. Lock the draft and its owner's access row
-- before checking authority so a concurrent revision or suspension cannot race a commit.
create function private.extraction_authority_failure(p_job public.processing_jobs)
returns text language plpgsql set search_path = '' as $$
begin
  perform 1 from private.account_access where profile_id = p_job.owner_id and role = 'professor'
    and approval_status = 'approved' and account_status = 'active' for share;
  if not found then return 'access_lost'; end if;
  perform 1 from public.course_versions v join public.courses c on c.id = v.course_id
    where v.id = p_job.live_target_version_id and c.professor_id = p_job.owner_id
      and v.published_at is null and v.format = 'text' and v.draft_revision = p_job.input_draft_revision
    for share of v;
  if not found then return 'stale_draft'; end if;
  return null;
end;
$$;

-- Claim and transition use one DB advisory lock. The supervisor must also stop
-- and await its parser before requesting another claim after any loss of authority.
create function public.claim_extraction_job()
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
        perform private.set_extraction_state(job, checked_at, 'queued', null, 1);
        perform pgmq.set_vt('authoring', job.queue_message_id, 0);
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

-- Use reviewed warning codes in callers. SQL bounds payloads and preserves raw segments.
create function private.store_extraction_run(
  p_job public.processing_jobs, p_finished_at timestamptz, p_outcome text,
  p_extractor_version text, p_warnings text[], p_segments jsonb
) returns void language plpgsql set search_path = '' as $$
declare
  run_id uuid;
  file_type text;
begin
  if jsonb_typeof(p_segments) is distinct from 'array' or cardinality(p_warnings) > 100
    or exists (select 1 from unnest(p_warnings) w where w is null or w !~ '^[a-z][a-z0-9_]{0,79}$') then
    raise exception 'Invalid extraction result' using errcode = '22023';
  end if;
  select media_type into file_type from public.source_files where id = p_job.source_file_id;
  insert into public.extraction_runs (job_id, source_file_id, extractor_version, outcome, warnings, started_at, finished_at)
    values (p_job.id, p_job.source_file_id, p_extractor_version, p_outcome, p_warnings, p_job.started_at, p_finished_at)
    returning id into run_id;
  insert into public.source_segments (extraction_run_id, position, text, page_number, slide_number, method, warnings)
  select run_id, position, text, page_number, slide_number, method, coalesce(warnings, '{}')
  from jsonb_to_recordset(p_segments)
    as s(position integer, text text, page_number integer, slide_number integer, method text, warnings text[]);
  if exists (
    select 1 from public.source_segments where extraction_run_id = run_id and (
      (page_number is not null and file_type <> 'application/pdf')
      or (slide_number is not null and file_type <> 'application/vnd.openxmlformats-officedocument.presentationml.presentation')
      or (method = 'unreadable' and text <> '')
      or cardinality(warnings) > 100
      or exists (select 1 from unnest(warnings) w where w is null or w !~ '^[a-z][a-z0-9_]{0,79}$')
    )
  ) or (
    select coalesce(sum(length(s.text)), 0) > 100000
      or (p_outcome = 'succeeded' and not coalesce(bool_or(btrim(s.text) <> ''), false))
    from public.source_segments s where s.extraction_run_id = run_id
  ) then raise exception 'Extraction content violates source bounds' using errcode = '23514'; end if;
end;
$$;

-- A null outcome renews. Terminal commit and delivery acknowledgement are atomic.
-- A valid worker may supply extraction diagnostics with a terminal failure.
create function public.transition_extraction_job(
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
    perform private.set_extraction_state(job, checked_at, 'queued', null, 1);
    perform pgmq.set_vt('authoring', job.queue_message_id, 0);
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

-- The file route resolves this projection with the user's JWT, then reads the
-- exact immutable object reference with the server client.
create function private.authorized_source_file(p_file_id uuid, p_lesson_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'kind', f.kind, 'original_filename', f.original_filename,
    'media_type', f.media_type, 'byte_size', f.byte_size)
  from public.source_files f where f.id = p_file_id and (
    (p_lesson_id is null and f.kind = 'document' and f.owner_id = auth.uid()
      and private.current_access_role() = 'professor')
    or (p_lesson_id is not null and exists (
      select 1 from public.lessons l where l.id = p_lesson_id
        and (l.video_file_id = f.id or l.caption_file_id = f.id)
        and private.can_read_course_version(l.course_version_id, true)
    ))
  );
$$;

create function public.authorized_source_file(p_file_id uuid, p_lesson_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.authorized_source_file($1, $2);
$$;

-- Corrections are a complete map keyed by segment UUID. Raw segments stay intact.
-- Edit and confirm are distinct operations so confirmation names the saved revision.
create function private.review_extraction(
  p_run_id uuid, p_expected_draft_revision integer, p_expected_review_revision integer,
  p_corrected_text jsonb, p_confirm boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  run public.extraction_runs;
  job public.processing_jobs;
  draft public.course_versions;
  proposed jsonb;
  usable boolean;
  characters bigint;
begin
  select j.* into job from public.processing_jobs j
    join public.extraction_runs r on r.job_id = j.id where r.id = p_run_id and j.owner_id = actor;
  if not found then raise exception 'Extraction review is unavailable' using errcode = '42501'; end if;
  if p_corrected_text is not null or p_confirm then
    if (p_corrected_text is not null and p_confirm) or p_expected_review_revision is null then
      raise exception 'Specify one extraction review operation and its revision' using errcode = '22023';
    end if;
    draft := private.lock_course_draft(job.live_target_version_id);
    perform private.check_draft_revision(draft.draft_revision, p_expected_draft_revision, draft.published_at);
  end if;
  select * into run from public.extraction_runs where id = p_run_id for update;
  if p_corrected_text is not null or p_confirm then
    if run.outcome <> 'succeeded' or draft.format <> 'text' then
      raise exception 'Extraction is unavailable for confirmation' using errcode = '23514';
    end if;
    if run.review_revision is distinct from p_expected_review_revision then
      raise exception 'Extraction review revision has changed' using errcode = 'PT409';
    end if;
    proposed := coalesce(p_corrected_text, run.corrected_text);
    if jsonb_typeof(proposed) <> 'object' or exists (
      select 1 from jsonb_each(proposed) e where jsonb_typeof(e.value) <> 'string' or not exists (
        select 1 from public.source_segments s where s.extraction_run_id = run.id
          and s.id::text = e.key and s.method <> 'unreadable'
      )
    ) then raise exception 'Invalid extraction corrections' using errcode = '22023'; end if;
    select coalesce(sum(length(text)), 0), coalesce(bool_or(btrim(text) <> ''), false)
      into characters, usable from (
        select coalesce(proposed ->> s.id::text, s.text) as text
        from public.source_segments s where s.extraction_run_id = run.id
      ) corrected;
    if characters > 100000 or (p_confirm and not usable) then
      raise exception 'Extraction content violates review bounds' using errcode = '23514';
    end if;
    if p_confirm and run.confirmed_revision is null then
      update public.extraction_runs set confirmed_revision = review_revision,
        confirmed_by = actor, confirmed_at = clock_timestamp()
      where id = run.id returning * into run;
    elsif p_corrected_text is not null and proposed is distinct from run.corrected_text then
      update public.extraction_runs set corrected_text = proposed, review_revision = review_revision + 1,
        confirmed_revision = null, confirmed_by = null, confirmed_at = null
      where id = run.id returning * into run;
    end if;
  end if;
  return jsonb_build_object(
    'id', run.id, 'job_id', run.job_id, 'source_file_id', run.source_file_id,
    'extractor_version', run.extractor_version, 'outcome', run.outcome, 'warnings', run.warnings,
    'started_at', run.started_at, 'finished_at', run.finished_at,
    'review_revision', run.review_revision, 'corrected_text', run.corrected_text,
    'confirmed_revision', run.confirmed_revision, 'confirmed_by', run.confirmed_by,
    'confirmed_at', run.confirmed_at, 'segments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'position', s.position, 'text', s.text, 'page_number', s.page_number,
        'slide_number', s.slide_number, 'method', s.method, 'warnings', s.warnings
      ) order by s.position), '[]'::jsonb)
      from public.source_segments s where extraction_run_id = run.id
    )
  );
end;
$$;

create function public.review_extraction(
  p_run_id uuid, p_expected_draft_revision integer default null,
  p_expected_review_revision integer default null, p_corrected_text jsonb default null,
  p_confirm boolean default false
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.review_extraction($1, $2, $3, $4, $5);
$$;

revoke all on function private.check_phase_03_lesson_media(), private.require_phase_03_publication_media(),
  private.check_phase_03_lesson_source(), private.extraction_active_time(public.processing_jobs, timestamptz),
  private.set_extraction_state(public.processing_jobs, timestamptz, text, text, integer),
  private.extraction_authority_failure(public.processing_jobs),
  private.store_extraction_run(public.processing_jobs, timestamptz, text, text, text[], jsonb)
  from public, anon, authenticated, service_role;

revoke all on function private.start_extraction(uuid, integer, uuid, uuid, uuid),
  public.start_extraction(uuid, integer, uuid, uuid, uuid),
  private.extraction_job_status(uuid, uuid, boolean), public.extraction_job_status(uuid, uuid, boolean),
  private.authorized_source_file(uuid, uuid), public.authorized_source_file(uuid, uuid),
  private.review_extraction(uuid, integer, integer, jsonb, boolean),
  public.review_extraction(uuid, integer, integer, jsonb, boolean)
  from public, anon, authenticated, service_role;
grant execute on function private.start_extraction(uuid, integer, uuid, uuid, uuid),
  public.start_extraction(uuid, integer, uuid, uuid, uuid),
  private.extraction_job_status(uuid, uuid, boolean), public.extraction_job_status(uuid, uuid, boolean),
  private.authorized_source_file(uuid, uuid), public.authorized_source_file(uuid, uuid),
  private.review_extraction(uuid, integer, integer, jsonb, boolean),
  public.review_extraction(uuid, integer, integer, jsonb, boolean) to authenticated;

revoke all on function public.finalize_source_file(uuid, uuid, uuid, uuid, text, text, text, integer),
  public.claim_extraction_job(), public.transition_extraction_job(uuid, uuid, text, text, text, text[], jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.finalize_source_file(uuid, uuid, uuid, uuid, text, text, text, integer),
  public.claim_extraction_job(), public.transition_extraction_job(uuid, uuid, text, text, text, text[], jsonb)
  to service_role;
