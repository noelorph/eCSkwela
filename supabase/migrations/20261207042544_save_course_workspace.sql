-- Keep receipts after deletion so an uncertain first save cannot recreate a deleted draft.
create table private.course_workspace_saves (
  professor_id uuid not null references public.profiles (id) on delete cascade,
  request_key uuid not null,
  input_fingerprint bytea not null,
  result jsonb not null,
  primary key (professor_id, request_key)
);

alter table private.course_workspace_saves enable row level security;
revoke all on private.course_workspace_saves from public, anon, authenticated, service_role;

create function private.save_course_workspace(p_request_key uuid, p_workspace jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  fingerprint bytea := sha256(convert_to(p_workspace::text, 'UTF8'));
  previous private.course_workspace_saves;
  version_id uuid := (p_workspace ->> 'version_id')::uuid;
  expected_revision integer := (p_workspace ->> 'draft_revision')::integer;
  draft_format text := p_workspace ->> 'format';
  course_changes jsonb := nullif(p_workspace -> 'course', 'null'::jsonb);
  assessment_edits jsonb := p_workspace -> 'assessments';
  expected_assessments jsonb := p_workspace -> 'assessment_revisions';
  deletions jsonb := p_workspace -> 'deleted_assessment_ids';
  draft public.course_versions;
  assessment public.assessment_versions;
  new_assessment_id uuid;
  edited record;
  deleted_id uuid;
  assessment_revisions jsonb;
  assessment_ids jsonb := '{}'::jsonb;
  result jsonb;
begin
  if p_request_key is null or jsonb_typeof(p_workspace) is distinct from 'object'
    or draft_format is null or draft_format not in ('text', 'video')
    or (version_id is null) <> (expected_revision is null)
    or (course_changes is not null and jsonb_typeof(course_changes) <> 'object')
    or jsonb_typeof(assessment_edits) is distinct from 'array'
    or jsonb_typeof(expected_assessments) is distinct from 'object'
    or jsonb_typeof(deletions) is distinct from 'array'
  then
    raise exception 'Expected a course workspace save request' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(actor::text || '/' || p_request_key::text, 5250205));
  select * into previous from private.course_workspace_saves s
    where s.professor_id = actor and s.request_key = p_request_key;
  if found then
    if previous.input_fingerprint is distinct from fingerprint then
      raise exception 'Request key already identifies a different draft save' using errcode = 'PT409';
    end if;
    if not exists (
      select 1 from public.course_versions v join public.courses c on c.id = v.course_id
      where v.id = (previous.result ->> 'version_id')::uuid and c.professor_id = actor
    ) then
      raise exception 'The saved draft is no longer available' using errcode = 'PT409';
    end if;
    return previous.result;
  end if;

  -- Match the graph -> course -> assessment lock order of existing mutations.
  if course_changes is not null then
    perform pg_advisory_xact_lock(5250201);
  end if;
  if version_id is null then
    if nullif(btrim(course_changes ->> 'title'), '') is null then
      raise exception 'Enter a working title' using errcode = '22023';
    end if;
    draft := private.create_course_draft(course_changes ->> 'title', draft_format);
  else
    draft := private.lock_course_draft(version_id);
    perform private.check_draft_revision(draft.draft_revision, expected_revision, draft.published_at);
    if draft.format <> draft_format then
      raise exception 'The course format has changed' using errcode = 'PT409';
    end if;
  end if;

  select coalesce(jsonb_object_agg(v.id, v.draft_revision), '{}'::jsonb) into assessment_revisions
    from public.assessment_versions v where v.course_version_id = draft.id;
  if assessment_revisions is distinct from expected_assessments then
    raise exception 'The course assessments have changed' using errcode = 'PT409';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(assessment_edits) as edit(id uuid, changes jsonb)
    group by edit.id
    having edit.id is null or count(*) > 1 or bool_or(
      jsonb_typeof(edit.changes) is distinct from 'object' or deletions ? edit.id::text
    )
  ) then
    raise exception 'Expected distinct assessment changes' using errcode = '22023';
  end if;

  for deleted_id in select value::uuid from jsonb_array_elements_text(deletions)
  loop
    if deleted_id is null or not (assessment_revisions ? deleted_id::text) then
      raise exception 'Assessment does not belong to this draft' using errcode = '22023';
    end if;
    perform private.delete_assessment_draft(deleted_id, (assessment_revisions ->> deleted_id::text)::integer);
  end loop;

  if course_changes is not null then
    -- Questions replaced later in this transaction may still reference lessons being removed now.
    if course_changes ? 'lessons' then
      delete from public.question_lesson_refs r
      using jsonb_to_recordset(assessment_edits) as edit(id uuid, changes jsonb)
      where r.course_version_id = draft.id and r.assessment_version_id = edit.id
        and edit.changes ? 'questions';
    end if;
    draft := private.save_course_draft(draft.id, draft.draft_revision, course_changes);
  end if;

  for edited in select * from jsonb_to_recordset(assessment_edits) as edit(id uuid, changes jsonb)
  loop
    if assessment_revisions ? edited.id::text then
      select v.* into strict assessment
        from public.assessment_versions v where v.course_version_id = draft.id and v.id = edited.id;
    else
      -- The workspace receipt already guards creation and the parent draft is locked.
      insert into public.assessments (purpose, course_id, author_id)
      values ('course', draft.course_id, actor) returning id into new_assessment_id;
      insert into public.assessment_versions (assessment_id, purpose, version_number, course_version_id, course_id)
      values (new_assessment_id, 'course', 1, draft.id, draft.course_id) returning * into assessment;
      assessment_ids := assessment_ids || jsonb_build_object(edited.id, assessment.id);
    end if;
    assessment := private.save_assessment_draft(assessment.id, assessment.draft_revision, edited.changes);
  end loop;

  select jsonb_build_object(
    'version_id', draft.id,
    'draft_revision', draft.draft_revision,
    'assessment_revisions', coalesce(jsonb_object_agg(v.id, v.draft_revision), '{}'::jsonb),
    'assessment_ids', assessment_ids
  ) into result
    from public.assessment_versions v where v.course_version_id = draft.id;
  insert into private.course_workspace_saves (professor_id, request_key, input_fingerprint, result)
    values (actor, p_request_key, fingerprint, result);
  return result;
end;
$$;

create function public.save_course_workspace(p_request_key uuid, p_workspace jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.save_course_workspace($1, $2);
$$;

revoke all on function private.save_course_workspace(uuid, jsonb), public.save_course_workspace(uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.save_course_workspace(uuid, jsonb), public.save_course_workspace(uuid, jsonb)
  to authenticated;
