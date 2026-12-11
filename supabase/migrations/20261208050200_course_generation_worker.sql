-- Both authorised entry points call the same writes with a locked draft.
create function private.write_course_draft(p_draft public.course_versions, p_expected_revision integer, p_changes jsonb)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions := p_draft;
  submitted_lesson record;
  previous_lesson public.lessons;
  item jsonb;
  content_changed_lessons uuid[] := '{}';
  keep_lessons uuid[] := '{}';
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise exception 'Expected course draft fields' using errcode = '22023';
  end if;

  if p_changes ? 'lessons' then
    for item in select value from jsonb_array_elements(p_changes -> 'lessons')
    loop
      select * into submitted_lesson from jsonb_to_record(item) as fields(
        id uuid, position integer, title text, body_markdown text, required_for_completion boolean,
        video_file_id uuid, caption_file_id uuid, transcript_markdown text
      );
      if submitted_lesson.id is null or submitted_lesson.id = any(keep_lessons) then
        raise exception 'Expected unique lesson identifiers' using errcode = '22023';
      end if;
      keep_lessons := array_append(keep_lessons, submitted_lesson.id);
      select * into previous_lesson from public.lessons where id = submitted_lesson.id;
      if previous_lesson.id is not null and previous_lesson.course_version_id <> draft.id then
        raise exception 'Lesson belongs to another version' using errcode = '23514';
      end if;

      if not (item ? 'video_file_id') then submitted_lesson.video_file_id := previous_lesson.video_file_id; end if;
      if not (item ? 'caption_file_id') then submitted_lesson.caption_file_id := previous_lesson.caption_file_id; end if;
      if not (item ? 'transcript_markdown') then
        submitted_lesson.transcript_markdown := previous_lesson.transcript_markdown;
      end if;
      if draft.format = 'video' then
        submitted_lesson.body_markdown := null;
      end if;

      -- An inherited file remains usable on its copied lesson. A newly attached file must
      -- have been verified for this exact draft. The lesson trigger checks owner and kind.
      if (submitted_lesson.video_file_id is not null
          and submitted_lesson.video_file_id is distinct from previous_lesson.video_file_id
          and not exists (select 1 from public.source_files
            where id = submitted_lesson.video_file_id and media_version_id = draft.id))
        or (submitted_lesson.caption_file_id is not null
          and submitted_lesson.caption_file_id is distinct from previous_lesson.caption_file_id
          and not exists (select 1 from public.source_files
            where id = submitted_lesson.caption_file_id and media_version_id = draft.id))
      then raise exception 'Upload lesson media to this version before attaching it' using errcode = '23514'; end if;

      if previous_lesson.id is not null and (
        previous_lesson.title, previous_lesson.body_markdown, previous_lesson.video_file_id,
        previous_lesson.caption_file_id, previous_lesson.transcript_markdown
      ) is distinct from (
        submitted_lesson.title, submitted_lesson.body_markdown, submitted_lesson.video_file_id,
        submitted_lesson.caption_file_id, submitted_lesson.transcript_markdown
      ) then
        content_changed_lessons := array_append(content_changed_lessons, submitted_lesson.id);
      end if;

      insert into public.lessons as l (
        id, course_version_id, position, title, body_markdown, required_for_completion,
        video_file_id, caption_file_id, transcript_markdown
      ) values (
        submitted_lesson.id, draft.id, submitted_lesson.position, submitted_lesson.title,
        submitted_lesson.body_markdown, submitted_lesson.required_for_completion,
        submitted_lesson.video_file_id, submitted_lesson.caption_file_id, submitted_lesson.transcript_markdown
      ) on conflict (id) do update
      set position = excluded.position, title = excluded.title, body_markdown = excluded.body_markdown,
        required_for_completion = excluded.required_for_completion, video_file_id = excluded.video_file_id,
        caption_file_id = excluded.caption_file_id, transcript_markdown = excluded.transcript_markdown
      where l.course_version_id = draft.id and (
        l.position, l.title, l.body_markdown, l.required_for_completion,
        l.video_file_id, l.caption_file_id, l.transcript_markdown
      ) is distinct from (
        excluded.position, excluded.title, excluded.body_markdown, excluded.required_for_completion,
        excluded.video_file_id, excluded.caption_file_id, excluded.transcript_markdown
      );
      if not found and not exists (
        select 1 from public.lessons l where l.id = submitted_lesson.id and l.course_version_id = draft.id
      ) then
        raise exception 'Lesson belongs to another version' using errcode = '23514';
      end if;

      if item ? 'source_ref' then
        if previous_lesson.id is not null or draft.format <> 'text'
          or jsonb_typeof(item -> 'source_ref') is distinct from 'object' then
          raise exception 'Use a confirmed source to create a new text lesson' using errcode = '22023';
        end if;
        insert into public.lesson_source_refs (lesson_id, course_version_id, source_segment_id, source_review_revision)
        select submitted_lesson.id, draft.id, source.segment_id, source.review_revision
        from jsonb_to_record(item -> 'source_ref') as source(segment_id uuid, review_revision integer);
      end if;
    end loop;
    if exists (
      select 1 from public.question_lesson_refs r
      where r.course_version_id = draft.id and not (r.lesson_id = any(keep_lessons))
    ) then
      raise exception 'Update assessment lesson references before deleting lessons' using errcode = '23503';
    end if;
    delete from public.lessons l where l.course_version_id = draft.id and not (l.id = any(keep_lessons));

    update public.assessment_versions v set draft_revision = v.draft_revision + 1,
      reviewed_revision = null, reviewed_by = null, reviewed_at = null, updated_at = now()
    where v.course_version_id = draft.id and exists (
      select 1 from public.question_lesson_refs r
      where r.assessment_version_id = v.id and r.lesson_id = any(content_changed_lessons)
    );
  end if;

  if p_changes ? 'topic_ids' then
    delete from public.course_version_topics where course_version_id = draft.id;
    insert into public.course_version_topics (course_version_id, topic_id)
    select draft.id, id::uuid from jsonb_array_elements_text(p_changes -> 'topic_ids') as j(id);
  end if;
  if p_changes ? 'specialisation_ids' then
    delete from public.draft_course_specialisations where course_version_id = draft.id;
    insert into public.draft_course_specialisations (course_version_id, specialisation_id)
    select draft.id, id::uuid from jsonb_array_elements_text(p_changes -> 'specialisation_ids') as j(id);
  end if;
  if p_changes ? 'prerequisite_course_ids' then
    delete from public.course_prerequisites where course_version_id = draft.id;
    insert into public.course_prerequisites (course_version_id, course_id, prerequisite_course_id)
    select draft.id, draft.course_id, id::uuid from jsonb_array_elements_text(p_changes -> 'prerequisite_course_ids') as j(id);
    perform private.validate_course_prerequisites(draft.course_id, draft.id);
  end if;

  update public.course_versions v
  set title = case when p_changes ? 'title' then p_changes ->> 'title' else v.title end,
    summary = case when p_changes ? 'summary' then p_changes ->> 'summary' else v.summary end,
    completion_policy = case when p_changes ? 'completion_policy'
      then nullif(p_changes -> 'completion_policy', 'null'::jsonb) else v.completion_policy end,
    draft_revision = v.draft_revision + 1, reviewed_revision = null, reviewed_by = null,
    reviewed_at = null, updated_at = now()
  where v.id = draft.id returning * into draft;
  return draft;
end;
$$;

create function private.write_assessment_draft(p_draft public.assessment_versions, p_expected_revision integer, p_changes jsonb)
returns public.assessment_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.assessment_versions := p_draft;
  question record;
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise exception 'Expected assessment draft fields' using errcode = '22023';
  end if;

  if p_changes ? 'questions' then
    delete from public.questions where assessment_version_id = draft.id;
    for question in
      select * from jsonb_to_recordset(p_changes -> 'questions') as q(
        id uuid, position integer, type text, prompt text, options jsonb, correct_option_id uuid,
        explanation text, topic_ids uuid[], lesson_ids uuid[]
      )
    loop
      insert into public.questions (id, assessment_version_id, position, type, prompt)
      values (question.id, draft.id, question.position, question.type, question.prompt);
      insert into public.question_options (id, question_id, position, text)
      select o.id, question.id, o.position, o.text
      from jsonb_to_recordset(question.options) as o(id uuid, position integer, text text);
      if question.correct_option_id is not null or question.explanation is not null then
        insert into private.answer_keys (question_id, correct_option_id, explanation)
        values (question.id, question.correct_option_id, question.explanation);
      end if;
      insert into public.question_topics (question_id, topic_id)
      select question.id, id from unnest(question.topic_ids) as mapping(id);
      insert into public.question_lesson_refs (question_id, lesson_id, assessment_version_id, course_version_id)
      select question.id, id, draft.id, draft.course_version_id from unnest(question.lesson_ids) as mapping(id);
    end loop;
  end if;

  update public.assessment_versions v
  set title = case when p_changes ? 'title' then p_changes ->> 'title' else v.title end,
    required_for_completion = case when p_changes ? 'required_for_completion'
      then (p_changes ->> 'required_for_completion')::boolean else v.required_for_completion end,
    policy = case when p_changes -> 'policy' = 'null'::jsonb then null
      when p_changes ? 'policy' then jsonb_strip_nulls(jsonb_build_object(
        'version', p_changes -> 'policy' -> 'version',
        'passing_percentage', p_changes -> 'policy' -> 'passing_percentage',
        'attempt_limit', p_changes -> 'policy' -> 'attempt_limit',
        'feedback', p_changes -> 'policy' -> 'feedback'
      ))
      else v.policy end,
    draft_revision = v.draft_revision + 1, reviewed_revision = null, reviewed_by = null, reviewed_at = null,
    updated_at = now()
  where v.id = draft.id returning * into draft;
  return draft;
end;
$$;

create or replace function private.save_course_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_phase_02_role('professor');
  perform pg_advisory_xact_lock(5250201);
  return private.write_course_draft(private.lock_course_draft(p_version_id), p_expected_revision, p_changes);
end;
$$;

create or replace function private.save_assessment_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.assessment_versions language sql security definer set search_path = '' as $$
  select private.write_assessment_draft(private.lock_assessment_draft($1), $2, $3);
$$;

revoke all on function private.write_course_draft(public.course_versions,integer,jsonb),
  private.write_assessment_draft(public.assessment_versions,integer,jsonb)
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
  if exists (select 1 from public.processing_jobs
    where kind = 'course_draft' and state = 'running' and claim_expires_at > clock_timestamp())
  then return null; end if;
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

create table private.course_generation_citations (
  job_id uuid not null references private.course_generation_requests(job_id) on delete cascade,
  version_id uuid not null references public.course_versions(id) on delete cascade,
  run_id uuid not null references public.extraction_runs(id),
  review_revision integer not null,
  entity_kind text not null check (entity_kind in ('lesson', 'question')),
  entity_id uuid not null,
  reference text not null,
  primary key (job_id, entity_kind, entity_id, reference)
);
alter table private.course_generation_citations enable row level security;
revoke all on private.course_generation_citations from public, anon, authenticated, service_role;

create function private.owned_course_generation_citations(p_version_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('run_id', r.run_id, 'review_revision', r.review_revision,
    'entity_kind', r.entity_kind, 'entity_id', r.entity_id, 'reference', r.reference)
    order by r.entity_kind, r.entity_id, r.reference), '[]'::jsonb)
  from private.course_generation_citations r
  join public.course_versions v on v.id = r.version_id
  join public.courses c on c.id = v.course_id
  where v.id = p_version_id and c.professor_id = auth.uid() and private.current_access_role() = 'professor';
$$;

create function public.owned_course_generation_citations(p_version_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.owned_course_generation_citations($1);
$$;

create function private.course_generation_guard(p_job public.processing_jobs, p_review jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  failure text := private.extraction_authority_failure(p_job);
begin
  if failure is not null then return failure; end if;
  if exists (select 1 from public.lessons where course_version_id = p_job.live_target_version_id)
    or exists (select 1 from public.assessment_versions where course_version_id = p_job.live_target_version_id)
  then return 'stale_draft'; end if;

  perform 1 from public.extraction_runs r
    join public.processing_jobs j on j.id = r.job_id
    join public.source_files f on f.id = r.source_file_id
    where r.id = (p_review ->> 'id')::uuid and j.owner_id = p_job.owner_id
      and j.live_target_version_id = p_job.live_target_version_id and j.state = 'succeeded'
      and r.outcome = 'succeeded' and r.confirmed_by = p_job.owner_id
      and r.review_revision = (p_review ->> 'review_revision')::integer and r.confirmed_revision = r.review_revision
      and r.generation_draft_revision = p_job.input_draft_revision
      and f.id = p_job.source_file_id and f.owner_id = p_job.owner_id and f.kind = 'document'
      and j.id = (select id from public.processing_jobs where kind = 'document_extraction'
        and live_target_version_id = p_job.live_target_version_id and owner_id = p_job.owner_id
        order by accepted_at desc, id desc limit 1)
    for share of r;
  if not found then return 'stale_draft'; end if;
  return null;
end;
$$;

create function public.claim_course_generation()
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
    'claim_expires_at', job.claim_expires_at, 'deadline_at', job.deadline_at,
    'active_deadline_at', least(job.deadline_at, job.execution_started_at + interval '2 minutes' - job.active_time));
end;
$$;

create function private.require_course_generation_claim(p_job_id uuid, p_token uuid)
returns public.processing_jobs language plpgsql set search_path = '' as $$
declare job public.processing_jobs;
begin
  select j.* into job from public.processing_jobs j
    join private.course_generation_requests r on r.job_id = j.id
    where j.id = p_job_id and j.kind = 'course_draft' and j.state = 'running' and j.execution_token = p_token
      and j.claim_expires_at > clock_timestamp() and j.deadline_at > clock_timestamp();
  return job;
end;
$$;

create function public.prepare_course_generation(p_job_id uuid, p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs := private.require_course_generation_claim(p_job_id, p_token);
  request private.course_generation_requests;
  failure text;
begin
  if job.id is null then return jsonb_build_object('failure', 'claim_expired'); end if;
  select * into strict request from private.course_generation_requests where job_id = job.id;
  failure := private.course_generation_guard(job, request.review);
  if failure is not null then return jsonb_build_object('failure', failure); end if;
  return jsonb_build_object('source', jsonb_build_object('draft_id', job.live_target_version_id,
      'draft_revision', job.input_draft_revision, 'review', request.review),
    'types', request.types, 'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name)
      order by (ct.topic_id is not null) desc, t.name, t.id), '[]'::jsonb) from public.topics t
      left join public.course_version_topics ct on ct.topic_id = t.id and ct.course_version_id = job.live_target_version_id));
end;
$$;

create function public.reserve_course_generation(
  p_job_id uuid, p_claim_token uuid, p_digest text, p_input integer, p_output integer,
  p_pricing jsonb, p_mode text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs := private.require_course_generation_claim(p_job_id, p_claim_token);
  failure text;
begin
  if job.id is null then return 'claim_expired'; end if;
  failure := private.course_generation_guard(job,
    (select review from private.course_generation_requests where job_id = job.id));
  if failure is not null then return failure; end if;
  return public.reserve_ai_dispatch(p_job_id, p_claim_token, p_digest, p_input, p_output, p_pricing, p_mode);
end;
$$;

create function public.renew_course_generation(p_job_id uuid, p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.course_generation_requests where job_id = p_job_id) then return false; end if;
  return public.transition_paid_job(p_job_id, p_token, null, null);
end;
$$;

create function public.finish_course_generation(
  p_job_id uuid, p_token uuid, p_failure text default null, p_changes jsonb default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs;
  request private.course_generation_requests;
  draft public.course_versions;
  assessment public.assessment_versions;
  new_assessment_id uuid;
  failure text := p_failure;
  course_changes jsonb;
  invalid_citations boolean;
begin
  select * into request from private.course_generation_requests where job_id = p_job_id;
  if not found then return false; end if;
  if exists (select 1 from public.processing_jobs where id = p_job_id and state in ('succeeded', 'failed')) then
    perform pgmq.delete('course_generation', request.message_id);
    return true;
  end if;

  if failure is null then
    perform pg_advisory_xact_lock(5250201);
    job := private.require_course_generation_claim(p_job_id, p_token);
    if job.id is null then return false; end if;
    failure := private.course_generation_guard(job, request.review);
  end if;

  if failure is not null then
    if not public.transition_paid_job(p_job_id, p_token, 'failed', failure) then return false; end if;
  else
    -- Hold the canonical claim while applying the result and rollback if it expires during the write.
    select * into job from public.processing_jobs where id = p_job_id for update;
    if job.state <> 'running' or job.execution_token is distinct from p_token
      or job.claim_expires_at <= clock_timestamp() or job.deadline_at <= clock_timestamp() then return false; end if;
    if not exists (select 1 from private.ai_calls where job_id = job.id and settled_at is not null) then
      raise exception 'A completed simulated dispatch is required' using errcode = '23514';
    end if;
    select * into strict draft from public.course_versions where id = job.live_target_version_id for update;
    course_changes := jsonb_build_object('lessons', p_changes -> 'course' -> 'lessons',
      'title', case when private.nonblank_learning_text(draft.title) is null
        then p_changes -> 'course' ->> 'title' else draft.title end,
      'summary', case when private.nonblank_learning_text(draft.summary) is null
        then p_changes -> 'course' ->> 'summary' else draft.summary end
    );
    draft := private.write_course_draft(draft, job.input_draft_revision, course_changes);
    insert into public.assessments (purpose, course_id, author_id)
      values ('course', draft.course_id, job.owner_id) returning id into new_assessment_id;
    insert into public.assessment_versions (assessment_id, purpose, version_number, course_version_id, course_id)
      values (new_assessment_id, 'course', 1, draft.id, draft.course_id) returning * into assessment;
    assessment := private.write_assessment_draft(assessment, assessment.draft_revision,
      jsonb_build_object('title', p_changes -> 'assessment' -> 'title', 'questions', p_changes -> 'assessment' -> 'questions'));
    if not private.has_complete_course_content(draft) or not private.has_complete_assessment_content(assessment)
      or exists (select 1 from public.lessons where course_version_id = draft.id and required_for_completion is not null)
      or (select array_agg(distinct q.type order by q.type) from public.questions q
        where q.assessment_version_id = assessment.id) is distinct from request.types
      or exists (select 1 from public.questions q
        where q.assessment_version_id = assessment.id and (
          not exists (select 1 from private.answer_keys k where k.question_id = q.id
            and private.nonblank_learning_text(k.explanation) is not null)
          or not exists (select 1 from public.question_lesson_refs m where m.question_id = q.id)
          or not exists (select 1 from public.question_topics t where t.question_id = q.id)
        ))
    then raise exception 'Generated content is incomplete' using errcode = '23514'; end if;

    insert into private.course_generation_citations(job_id, version_id, run_id, review_revision, entity_kind, entity_id, reference)
    select job.id, draft.id, (request.review ->> 'id')::uuid, (request.review ->> 'review_revision')::integer,
      entity.kind, (entity.item ->> 'id')::uuid, ref.value
    from (
      select 'lesson' as kind, value as item from jsonb_array_elements(p_changes -> 'course' -> 'lessons')
      union all
      select 'question', value from jsonb_array_elements(p_changes -> 'assessment' -> 'questions')
    ) entity cross join lateral jsonb_array_elements_text(entity.item -> 'source_refs') ref(value);
    with allowed_references as (
      select segment.value ->> 'id' as reference
      from jsonb_array_elements(request.review -> 'segments') segment(value)
      where segment.value ->> 'method' in ('native', 'ocr')
        and private.nonblank_learning_text(coalesce(
          request.review -> 'corrected_text' ->> (segment.value ->> 'id'), segment.value ->> 'text'
        )) is not null
      union all
      select (addition.value ->> 'segment_id') || '/' || (addition.value ->> 'id')
      from jsonb_array_elements(request.review -> 'additions') addition(value)
      where private.nonblank_learning_text(addition.value ->> 'text') is not null
    ), generated_entities as (
      select 'lesson' as kind, l.id from public.lessons l where l.course_version_id = draft.id
      union all
      select 'question', q.id from public.questions q where q.assessment_version_id = assessment.id
    ), stored_citations as (
      select entity_kind, entity_id, reference from private.course_generation_citations where job_id = job.id
    )
    select exists (
      select from stored_citations c where not exists (select from allowed_references a where a.reference = c.reference)
    ) or exists (
      select kind, id from generated_entities except select entity_kind, entity_id from stored_citations
    ) into invalid_citations;
    if invalid_citations then
      raise exception 'Generated content requires exact confirmed source citations' using errcode = '23514';
    end if;
    insert into public.lesson_source_refs (lesson_id, course_version_id, source_segment_id, source_review_revision)
    select c.entity_id, draft.id, s.id, c.review_revision
      from private.course_generation_citations c join public.source_segments s
        on s.id::text = c.reference and s.extraction_run_id = c.run_id
      where c.job_id = job.id and c.entity_kind = 'lesson'
      and not exists (select 1 from public.lesson_source_refs r
        where r.lesson_id = c.entity_id and r.source_segment_id = s.id);

    if not public.transition_paid_job(p_job_id, p_token, 'succeeded', null) then
      raise exception 'Generation claim expired before commit' using errcode = 'PT409';
    end if;
  end if;

  perform pgmq.delete('course_generation', request.message_id);
  return true;
end;
$$;

revoke all on function private.course_generation_guard(public.processing_jobs,jsonb),
  private.require_course_generation_claim(uuid,uuid),
  private.owned_course_generation_citations(uuid), public.owned_course_generation_citations(uuid),
  public.claim_course_generation(), public.prepare_course_generation(uuid,uuid),
  public.reserve_course_generation(uuid,uuid,text,integer,integer,jsonb,text),
  public.renew_course_generation(uuid,uuid), public.finish_course_generation(uuid,uuid,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.owned_course_generation_citations(uuid), public.owned_course_generation_citations(uuid)
  to authenticated;
grant execute on function public.claim_course_generation(), public.prepare_course_generation(uuid,uuid),
  public.reserve_course_generation(uuid,uuid,text,integer,integer,jsonb,text),
  public.renew_course_generation(uuid,uuid), public.finish_course_generation(uuid,uuid,text,jsonb) to service_role;
