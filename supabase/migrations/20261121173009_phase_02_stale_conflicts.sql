-- Stale application revisions cannot succeed if PostgREST retries the transaction.
-- Return HTTP 409 without raising PostgreSQL's retryable serialization failure.

create or replace function private.check_draft_revision(p_current integer, p_expected integer, p_published timestamptz)
returns void language plpgsql set search_path = '' as $$
begin
  if p_published is not null then
    raise exception 'The published version is immutable' using errcode = '55000';
  end if;
  if p_current is distinct from p_expected then
    raise exception 'The draft revision has changed' using errcode = 'PT409';
  end if;
end;
$$;

create or replace function private.publish_course(
  p_version_id uuid, p_expected_revision integer, p_expected_assessment_revisions jsonb
)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  draft public.course_versions;
begin
  perform pg_advisory_xact_lock(5250201);
  draft := private.lock_course_draft(p_version_id);
  if p_expected_assessment_revisions is distinct from (
    select coalesce(jsonb_object_agg(v.id, v.draft_revision), '{}'::jsonb)
    from public.assessment_versions v where v.course_version_id = draft.id
  ) then
    raise exception 'The assessment drafts have changed' using errcode = 'PT409';
  end if;
  if draft.published_at is not null and draft.draft_revision = p_expected_revision then
    return draft;
  end if;
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);

  if (select availability from public.courses where id = draft.course_id) in ('archived', 'unpublished') then
    raise exception 'A moderated course cannot be relisted by publication' using errcode = '55000';
  end if;
  if draft.reviewed_revision is distinct from draft.draft_revision or draft.reviewed_by is distinct from actor then
    raise exception 'Confirm the current course review before publishing' using errcode = '23514';
  end if;
  if draft.completion_policy is null or exists (
    select 1 from public.lessons where course_version_id = draft.id and required_for_completion is null
  ) then
    raise exception 'Confirm completion policy and lesson requirements before publishing' using errcode = '23514';
  end if;
  if not exists (select 1 from public.assessment_versions v where v.course_version_id = draft.id)
    or exists (
      select 1 from public.assessment_versions v where v.course_version_id = draft.id
        and (v.reviewed_revision is distinct from v.draft_revision or v.reviewed_by is distinct from actor)
    )
  then
    raise exception 'Confirm review and policy for every assessment before publishing' using errcode = '23514';
  end if;
  perform private.validate_course_prerequisites(draft.course_id, draft.id);

  update public.assessment_versions set published_by = actor, published_at = now(), updated_at = now()
  where course_version_id = draft.id;
  update public.course_versions set published_by = actor, published_at = now(), updated_at = now()
  where id = draft.id returning * into draft;
  delete from public.course_specialisations where course_id = draft.course_id;
  insert into public.course_specialisations (course_id, specialisation_id)
  select draft.course_id, mapping.specialisation_id from public.draft_course_specialisations mapping
  where mapping.course_version_id = draft.id;
  delete from public.draft_course_specialisations where course_version_id = draft.id;
  update public.courses set current_published_version_id = draft.id, availability = 'published', updated_at = now()
  where id = draft.course_id;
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
  insert into public.lessons (id, course_version_id, position, title, body_markdown, required_for_completion)
  select (lesson_map ->> l.id::text)::uuid, draft.id, l.position, l.title, l.body_markdown, l.required_for_completion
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

create or replace function private.enroll_in_course(p_course_id uuid, p_expected_version_id uuid default null)
returns public.enrollments language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  enrollment public.enrollments;
  course public.courses;
begin
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 5250202));
  select * into enrollment from public.enrollments where student_id = actor and course_id = p_course_id;
  if found then return enrollment; end if;

  select * into course from public.courses where id = p_course_id and availability = 'published' for share;
  if not found or not exists (
    select 1 from public.course_versions v where v.id = course.current_published_version_id
      and v.published_at is not null
  ) then raise exception 'Course is unavailable' using errcode = '42501'; end if;
  if p_expected_version_id is not null and course.current_published_version_id <> p_expected_version_id then
    raise exception 'Confirm the current published course version' using errcode = 'PT409';
  end if;
  insert into public.enrollments (student_id, course_id, course_version_id)
  values (actor, course.id, course.current_published_version_id) returning * into enrollment;
  perform private.reconcile_course_completions(actor, enrollment.id);
  return enrollment;
end;
$$;

create or replace function private.start_assessment_attempt(p_version_id uuid, p_enrollment_id uuid default null)
returns public.assessment_attempts language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  version public.assessment_versions;
  enrollment public.enrollments;
  attempt public.assessment_attempts;
  previous_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 5250202));
  select * into version from public.assessment_versions v
  where v.id = p_version_id and v.published_at is not null;
  if not found then raise exception 'Assessment is unavailable' using errcode = '42501'; end if;

  if version.purpose = 'course' then
    enrollment := private.check_study_enrollment(p_enrollment_id, actor);
    if enrollment.course_version_id <> version.course_version_id then
      raise exception 'Assessment is unavailable in this enrollment' using errcode = '42501';
    end if;
    select * into attempt from public.assessment_attempts t where t.student_id = actor
      and t.assessment_version_id = version.id and t.enrollment_id = enrollment.id and t.submitted_at is null;
    if found then return attempt; end if;
  else
    if p_enrollment_id is not null then
      raise exception 'Diagnostic attempts are independent from courses' using errcode = '22023';
    end if;
    select * into attempt from public.assessment_attempts t where t.student_id = actor
      and t.purpose = 'diagnostic' and t.submitted_at is null;
    if found then return attempt; end if;

    -- Do not start a superseded diagnostic version or race its replacement.
    perform 1 from public.assessments where id = version.assessment_id for share;
    if exists (
      select 1 from public.assessment_versions v where v.assessment_id = version.assessment_id
        and v.published_at is not null and v.version_number > version.version_number
    ) then raise exception 'Select the current diagnostic version' using errcode = 'PT409'; end if;
  end if;

  select coalesce(max(t.attempt_number), 0) into previous_count
  from public.assessment_attempts t where t.student_id = actor and t.assessment_version_id = version.id;
  if previous_count >= (case when jsonb_typeof(version.policy -> 'attempt_limit') = 'number'
    then (version.policy ->> 'attempt_limit')::integer end)
  then raise exception 'The assessment attempt limit has been reached' using errcode = '55000'; end if;

  insert into public.assessment_attempts
    (student_id, assessment_version_id, purpose, enrollment_id, course_version_id, attempt_number)
  values (actor, version.id, version.purpose, enrollment.id, enrollment.course_version_id, previous_count + 1)
  returning * into attempt;
  return attempt;
end;
$$;
