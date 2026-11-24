-- Persist the confirmed source snapshot with a new lesson and preserve it through revisions.
create or replace function private.check_phase_03_lesson_source() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  version_id uuid := case when tg_op = 'DELETE' then old.course_version_id else new.course_version_id end;
  version_format text;
  published timestamptz;
  course_owner uuid;
  previous_version_id uuid;
  source_text text;
  source_actor uuid;
  source_time timestamptz;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Replace draft source associations instead of changing them' using errcode = '55000';
  end if;
  select v.format, v.published_at, c.professor_id, c.current_published_version_id
    into version_format, published, course_owner, previous_version_id
  from public.course_versions v join public.courses c on c.id = v.course_id
  where v.id = version_id for update of v;
  if published is not null then
    raise exception 'Published lesson sources are immutable' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if version_format is distinct from 'text' then
    raise exception 'Confirmed lesson source requires a text draft' using errcode = '23514';
  end if;

  -- The revision operation supplies an immutable snapshot from the current published version.
  -- The ordinary save supplies neither its text nor its confirmation metadata.
  if new.confirmed_text is not null or new.confirmed_by is not null or new.confirmed_at is not null then
    if not exists (
      select 1 from public.lesson_source_refs prior
      where prior.course_version_id = previous_version_id and prior.confirmed_by = course_owner
        and (prior.source_segment_id, prior.source_review_revision, prior.confirmed_text, prior.confirmed_by, prior.confirmed_at)
        = (new.source_segment_id, new.source_review_revision, new.confirmed_text, new.confirmed_by, new.confirmed_at)
    ) then
      raise exception 'Copied lesson source is unavailable' using errcode = '23514';
    end if;
    return new;
  end if;

  select coalesce(r.corrected_text ->> s.id::text, s.text), r.confirmed_by, r.confirmed_at
    into source_text, source_actor, source_time
  from public.source_segments s join public.extraction_runs r on r.id = s.extraction_run_id
  join public.processing_jobs j on j.id = r.job_id
  where s.id = new.source_segment_id and s.method <> 'unreadable'
    and j.live_target_version_id = version_id and j.owner_id = course_owner and j.state = 'succeeded'
    and r.outcome = 'succeeded' and r.confirmed_revision = new.source_review_revision
    and r.review_revision = new.source_review_revision and r.confirmed_by = course_owner
  for share of r;
  if nullif(btrim(source_text), '') is null then
    raise exception 'The selected extraction has changed or is unavailable' using errcode = 'PT409';
  end if;
  new.confirmed_text := source_text;
  new.confirmed_by := source_actor;
  new.confirmed_at := source_time;
  return new;
end;
$$;

-- Lesson confirmation and ordering affect the course review.
-- Only edits to lesson content invalidate assessments that reference the lesson.
create or replace function private.save_course_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions;
  submitted_lesson record;
  previous_lesson public.lessons;
  item jsonb;
  content_changed_lessons uuid[] := '{}';
  keep_lessons uuid[] := '{}';
begin
  -- Serialize graph changes with publications so mutually dependent releases cannot race.
  perform private.require_phase_02_role('professor');
  perform pg_advisory_xact_lock(5250201);
  draft := private.lock_course_draft(p_version_id);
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

create or replace function private.revise_course(p_course_id uuid, p_expected_published_version_id uuid)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  course public.courses;
  original public.course_versions;
  draft public.course_versions;
  copied_assessment uuid;
  copied_question uuid;
  copied_option uuid;
  lesson_map jsonb;
  source_assessment public.assessment_versions;
  source_question public.questions;
  source_option public.question_options;
begin
  perform pg_advisory_xact_lock(5250201);
  select * into course from public.courses c where c.id = p_course_id and c.professor_id = actor for update;
  if not found then raise exception 'Course is unavailable' using errcode = '42501'; end if;
  if course.current_published_version_id is null
    or course.current_published_version_id is distinct from p_expected_published_version_id
  then raise exception 'The published version has changed' using errcode = 'PT409'; end if;
  select * into draft from public.course_versions v where v.course_id = course.id and v.published_at is null;
  if found then return draft; end if;

  select * into original from public.course_versions v where v.id = course.current_published_version_id;
  insert into public.course_versions (course_id, version_number, format, title, summary, completion_policy)
  values (original.course_id, original.version_number + 1, original.format,
    original.title, original.summary, original.completion_policy) returning * into draft;

  select coalesce(jsonb_object_agg(l.id, gen_random_uuid()), '{}'::jsonb) into lesson_map
  from public.lessons l where l.course_version_id = original.id;
  insert into public.lessons (id, course_version_id, position, title, body_markdown, required_for_completion,
    video_file_id, caption_file_id, transcript_markdown)
  select (lesson_map ->> l.id::text)::uuid, draft.id, l.position, l.title, l.body_markdown, l.required_for_completion,
    l.video_file_id, l.caption_file_id, l.transcript_markdown
  from public.lessons l where l.course_version_id = original.id;

  insert into public.lesson_source_refs (
    lesson_id, course_version_id, source_segment_id, source_review_revision, confirmed_text, confirmed_by, confirmed_at
  )
  select (lesson_map ->> r.lesson_id::text)::uuid, draft.id, r.source_segment_id,
    r.source_review_revision, r.confirmed_text, r.confirmed_by, r.confirmed_at
  from public.lesson_source_refs r where r.course_version_id = original.id;

  insert into public.draft_course_specialisations (course_version_id, specialisation_id)
  select draft.id, m.specialisation_id from public.course_specialisations m where m.course_id = course.id;
  insert into public.course_version_topics (course_version_id, topic_id)
  select draft.id, m.topic_id from public.course_version_topics m where m.course_version_id = original.id;
  insert into public.course_prerequisites (course_version_id, course_id, prerequisite_course_id)
  select draft.id, course.id, p.prerequisite_course_id from public.course_prerequisites p
  where p.course_version_id = original.id;

  for source_assessment in select * from public.assessment_versions v where v.course_version_id = original.id loop
    insert into public.assessment_versions (
      assessment_id, purpose, version_number, course_version_id, course_id, title, required_for_completion, policy
    ) values (
      source_assessment.assessment_id, 'course', source_assessment.version_number + 1,
      draft.id, course.id, source_assessment.title, source_assessment.required_for_completion, source_assessment.policy
    ) returning id into copied_assessment;

    for source_question in select * from public.questions q where q.assessment_version_id = source_assessment.id loop
      insert into public.questions (assessment_version_id, position, type, prompt)
      values (copied_assessment, source_question.position, source_question.type, source_question.prompt)
      returning id into copied_question;
      for source_option in select * from public.question_options o where o.question_id = source_question.id loop
        insert into public.question_options (question_id, position, text)
        values (copied_question, source_option.position, source_option.text) returning id into copied_option;
        insert into private.answer_keys (question_id, correct_option_id, explanation)
        select copied_question, copied_option, k.explanation from private.answer_keys k
        where k.question_id = source_question.id and k.correct_option_id = source_option.id;
      end loop;

      insert into public.question_topics (question_id, topic_id)
      select copied_question, t.topic_id from public.question_topics t where t.question_id = source_question.id;
      insert into public.question_lesson_refs (question_id, lesson_id, assessment_version_id, course_version_id)
      select copied_question, (lesson_map ->> r.lesson_id::text)::uuid, copied_assessment, draft.id
      from public.question_lesson_refs r where r.question_id = source_question.id;
    end loop;
  end loop;
  return draft;
end;
$$;

create function private.owned_lesson_sources(p_version_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'lesson_id', ref.lesson_id, 'source_file_id', f.id, 'original_filename', f.original_filename,
    'confirmed_text', ref.confirmed_text, 'source_review_revision', ref.source_review_revision,
    'confirmed_at', ref.confirmed_at, 'position', s.position, 'page_number', s.page_number,
    'slide_number', s.slide_number, 'method', s.method
  ) order by l.position, s.position, s.id), '[]'::jsonb)
  from public.lesson_source_refs ref
  join public.lessons l on l.id = ref.lesson_id and l.course_version_id = ref.course_version_id
  join public.course_versions v on v.id = ref.course_version_id and v.format = 'text'
  join public.courses c on c.id = v.course_id
  join public.source_segments s on s.id = ref.source_segment_id
  join public.extraction_runs r on r.id = s.extraction_run_id
  join public.source_files f on f.id = r.source_file_id and f.owner_id = c.professor_id and f.kind = 'document'
  where v.id = p_version_id and c.professor_id = auth.uid()
    and private.current_access_role() = 'professor';
$$;

create function public.owned_lesson_sources(p_version_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.owned_lesson_sources($1);
$$;

revoke all on function private.owned_lesson_sources(uuid), public.owned_lesson_sources(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.owned_lesson_sources(uuid), public.owned_lesson_sources(uuid)
  to authenticated;
