-- Legacy media keys cannot be converted safely without moving the objects.
do $media_preflight$
begin
  if exists (select 1 from public.source_files where kind in ('video', 'caption'))
    or exists (select 1 from public.lessons where video_file_id is not null or caption_file_id is not null) then
    raise exception 'Existing lesson media requires a preservation migration' using errcode = '55000';
  end if;
end;
$media_preflight$;

-- The originating draft identity survives draft deletion.
alter table public.source_files
  add column media_version_id uuid,
  drop constraint source_files_check,
  add constraint source_files_media_version_scope
    check ((kind = 'document') = (media_version_id is null)),
  add constraint source_files_object_key_by_kind check (
    (kind = 'document' and object_key = owner_id::text || '/' || id::text)
    or (kind in ('video', 'caption')
      and object_key ~ '^media/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      and substring(object_key from 7) not in (id::text, owner_id::text))
  );

create function private.finalize_course_file(
  p_id uuid, p_owner_id uuid, p_session_id uuid, p_version_id uuid,
  p_kind text, p_original_filename text, p_media_type text, p_byte_size integer, p_object_key text
) returns uuid language plpgsql set search_path = '' as $$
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
      and name = p_object_key
  ) then raise exception 'Uploaded object is unavailable' using errcode = '23503'; end if;
  select * into committed from public.source_files where id = p_id;
  if found then
    if (committed.owner_id, committed.kind, committed.original_filename, committed.media_type, committed.byte_size, committed.media_version_id, committed.object_key)
      is distinct from (p_owner_id, p_kind, p_original_filename, p_media_type, p_byte_size, case when p_kind <> 'document' then p_version_id end, p_object_key) then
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
  insert into public.source_files (id, owner_id, kind, object_key, original_filename, media_type, byte_size, media_version_id)
  values (p_id, p_owner_id, p_kind, p_object_key,
    p_original_filename, p_media_type, p_byte_size, case when p_kind <> 'document' then p_version_id end);
  return p_id;
end;
$$;

create or replace function public.finalize_source_file(
  p_id uuid, p_owner_id uuid, p_session_id uuid, p_version_id uuid,
  p_kind text, p_original_filename text, p_media_type text, p_byte_size integer
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if p_kind is distinct from 'document' then
    raise exception 'Expected document source file' using errcode = '22023';
  end if;
  return private.finalize_course_file(p_id, p_owner_id, p_session_id, p_version_id,
    p_kind, p_original_filename, p_media_type, p_byte_size, p_owner_id::text || '/' || p_id::text);
end;
$$;

create function public.finalize_lesson_media(
  p_id uuid, p_owner_id uuid, p_session_id uuid, p_version_id uuid,
  p_kind text, p_original_filename text, p_media_type text, p_byte_size integer, p_object_key text
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if p_kind is null or p_kind not in ('video', 'caption') then
    raise exception 'Expected lesson media' using errcode = '22023';
  end if;
  return private.finalize_course_file(p_id, p_owner_id, p_session_id, p_version_id,
    p_kind, p_original_filename, p_media_type, p_byte_size, p_object_key);
end;
$$;

revoke all on function private.finalize_course_file(uuid, uuid, uuid, uuid, text, text, text, integer, text),
  public.finalize_lesson_media(uuid, uuid, uuid, uuid, text, text, text, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.finalize_lesson_media(uuid, uuid, uuid, uuid, text, text, text, integer, text)
  to service_role;

create or replace function private.create_course_draft(p_title text, p_format text) returns public.course_versions
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  course_id uuid;
  draft public.course_versions;
begin
  if p_format is null or p_format not in ('text', 'video') then
    raise exception 'Choose Text or Video' using errcode = '22023';
  end if;
  insert into public.courses (professor_id) values (actor) returning id into course_id;
  insert into public.course_versions (course_id, version_number, title, format) values (course_id, 1, p_title, p_format)
    returning * into draft;
  return draft;
end;
$$;

create or replace function private.create_course_draft(p_title text)
returns public.course_versions language sql security definer set search_path = '' as $$
  select private.create_course_draft($1, 'text');
$$;

create function public.create_course_draft(p_title text, p_format text)
returns public.course_versions language sql security invoker set search_path = '' as $$
  select private.create_course_draft($1, $2);
$$;

revoke all on function private.create_course_draft(text, text), public.create_course_draft(text, text)
  from public, anon, authenticated, service_role;
grant execute on function private.create_course_draft(text, text), public.create_course_draft(text, text)
  to authenticated;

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

create or replace function private.review_course_draft(p_version_id uuid, p_expected_revision integer)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare draft public.course_versions := private.lock_course_draft(p_version_id);
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if nullif(btrim(draft.title), '') is null or nullif(btrim(draft.summary), '') is null
    or not exists (select 1 from public.lessons where course_version_id = draft.id)
    or exists (
      select 1 from public.lessons where course_version_id = draft.id
        and (nullif(btrim(title), '') is null
          or (draft.format = 'text' and nullif(btrim(body_markdown), '') is null)
          or (draft.format = 'video' and (
            video_file_id is null or caption_file_id is null
            or transcript_markdown !~ '[^[:space:]]' or transcript_markdown is null
          )))
    )
  then
    raise exception 'Complete the course title, summary and lessons before review' using errcode = '23514';
  end if;

  update public.course_versions set reviewed_revision = draft_revision, reviewed_by = auth.uid(),
    reviewed_at = now(), updated_at = now() where id = draft.id returning * into draft;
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

create or replace function private.authorized_source_file(p_file_id uuid, p_lesson_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'kind', f.kind, 'original_filename', f.original_filename,
    'media_type', f.media_type, 'byte_size', f.byte_size)
  from public.source_files f where f.id = p_file_id and (
    (p_lesson_id is null and f.kind = 'document' and f.owner_id = auth.uid()
      and private.current_access_role() = 'professor')
  );
$$;

-- The enrollment ID is part of the study grant. A professor can preview only
-- an attached, saved lesson in their own editable video draft.
create function private.authorized_lesson_media(p_file_id uuid, p_lesson_id uuid, p_enrollment_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'kind', f.kind, 'media_type', f.media_type,
    'byte_size', f.byte_size)
  from public.source_files f
  join public.lessons l on l.id = p_lesson_id and (
    (f.kind = 'video' and l.video_file_id = f.id) or
    (f.kind = 'caption' and l.caption_file_id = f.id)
  )
  join public.course_versions v on v.id = l.course_version_id and v.format = 'video'
  join public.courses c on c.id = v.course_id and c.professor_id = f.owner_id
  where f.id = p_file_id and (
    (p_enrollment_id is null and private.current_access_role() = 'professor'
      and c.professor_id = auth.uid() and v.published_at is null and c.availability in ('draft', 'published'))
    or (p_enrollment_id is not null and private.current_access_role() = 'student'
      and v.published_at is not null and c.availability in ('published', 'archived') and exists (
        select 1 from public.enrollments e where e.id = p_enrollment_id and e.student_id = auth.uid()
          and e.course_id = c.id and e.course_version_id = v.id
      ))
  );
$$;

create function public.authorized_lesson_media(p_file_id uuid, p_lesson_id uuid, p_enrollment_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.authorized_lesson_media($1, $2, $3);
$$;

revoke all on function private.authorized_lesson_media(uuid, uuid, uuid),
  public.authorized_lesson_media(uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.authorized_lesson_media(uuid, uuid, uuid),
  public.authorized_lesson_media(uuid, uuid, uuid) to authenticated;
