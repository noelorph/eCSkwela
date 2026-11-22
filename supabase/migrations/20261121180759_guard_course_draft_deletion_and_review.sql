-- Lesson confirmation and ordering affect the course review.
-- Only edits to lesson content invalidate assessments that reference the lesson.
create or replace function private.save_course_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions;
  submitted_lesson record;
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
    for submitted_lesson in
      select * from jsonb_to_recordset(p_changes -> 'lessons')
        as l(id uuid, position integer, title text, body_markdown text, required_for_completion boolean)
    loop
      if submitted_lesson.id is null or submitted_lesson.id = any(keep_lessons) then
        raise exception 'Expected unique lesson identifiers' using errcode = '22023';
      end if;
      keep_lessons := array_append(keep_lessons, submitted_lesson.id);
      if exists (
        select 1 from public.lessons l where l.id = submitted_lesson.id and l.course_version_id <> draft.id
      ) then
        raise exception 'Lesson belongs to another version' using errcode = '23514';
      end if;
      if exists (
        select 1 from public.lessons l
        where l.id = submitted_lesson.id and l.course_version_id = draft.id
          and (l.title, l.body_markdown) is distinct from (submitted_lesson.title, submitted_lesson.body_markdown)
      ) then
        content_changed_lessons := array_append(content_changed_lessons, submitted_lesson.id);
      end if;
      insert into public.lessons as l (id, course_version_id, position, title, body_markdown, required_for_completion)
      values (submitted_lesson.id, draft.id, submitted_lesson.position, submitted_lesson.title,
        submitted_lesson.body_markdown, submitted_lesson.required_for_completion)
      on conflict (id) do update
        set position = excluded.position, title = excluded.title, body_markdown = excluded.body_markdown,
          required_for_completion = excluded.required_for_completion
      where l.course_version_id = draft.id and (l.position, l.title, l.body_markdown, l.required_for_completion)
        is distinct from (excluded.position, excluded.title, excluded.body_markdown, excluded.required_for_completion);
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

-- Replace the old entry points so callers must confirm the attached assessment revisions.
drop function public.delete_course_draft(uuid, integer);
drop function private.delete_course_draft(uuid, integer);

create function private.delete_course_draft(
  p_version_id uuid, p_expected_revision integer, p_expected_assessment_revisions jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare draft public.course_versions := private.lock_course_draft(p_version_id);
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  -- Assessment writes acquire the same course lock before changing attached drafts.
  if p_expected_assessment_revisions is distinct from (
    select coalesce(jsonb_object_agg(v.id, v.draft_revision), '{}'::jsonb)
    from public.assessment_versions v where v.course_version_id = draft.id
  ) then
    raise exception 'The assessment drafts have changed' using errcode = 'PT409';
  end if;
  delete from public.assessment_versions where course_version_id = draft.id;
  delete from public.course_versions where id = draft.id;
  -- A stable assessment identity remains if it has any earlier versions.
  delete from public.assessments a where a.course_id = draft.course_id
    and not exists (select 1 from public.assessment_versions v where v.assessment_id = a.id);
  delete from public.courses where id = draft.course_id and availability = 'draft';
  return draft.id;
end;
$$;

create function public.delete_course_draft(
  p_version_id uuid, p_expected_revision integer, p_expected_assessment_revisions jsonb
) returns uuid language sql security invoker set search_path = '' as $$
  select private.delete_course_draft($1, $2, $3);
$$;

revoke all on function private.delete_course_draft(uuid, integer, jsonb),
  public.delete_course_draft(uuid, integer, jsonb) from public, anon, authenticated, service_role;
grant execute on function private.delete_course_draft(uuid, integer, jsonb),
  public.delete_course_draft(uuid, integer, jsonb) to authenticated;
