-- Keep the receipt after a draft is deleted so an uncertain retry cannot recreate it.
create table private.assessment_draft_requests (
  professor_id uuid not null references public.profiles (id) on delete cascade,
  request_key uuid not null,
  course_version_id uuid not null,
  input_draft_revision integer not null check (input_draft_revision > 0),
  assessment_version_id uuid not null,
  primary key (professor_id, request_key)
);

alter table private.assessment_draft_requests enable row level security;
revoke all on private.assessment_draft_requests from public, anon, authenticated, service_role;

drop function public.create_assessment_draft(uuid, integer);
drop function private.create_assessment_draft(uuid, integer);

create function private.create_assessment_draft(
  p_course_version_id uuid, p_expected_revision integer, p_request_key uuid
) returns public.assessment_versions language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  course_draft public.course_versions;
  previous private.assessment_draft_requests;
  new_assessment uuid;
  draft public.assessment_versions;
begin
  if p_request_key is null then
    raise exception 'An assessment draft request key is required' using errcode = '22023';
  end if;

  -- A key can be retried against a different course, so serialize it before locking the course.
  perform pg_advisory_xact_lock(hashtextextended(actor::text || '/' || p_request_key::text, 5250203));
  course_draft := private.lock_course_draft(p_course_version_id);
  select * into previous from private.assessment_draft_requests r
    where r.professor_id = actor and r.request_key = p_request_key;
  if found then
    if (previous.course_version_id, previous.input_draft_revision)
      is distinct from (p_course_version_id, p_expected_revision) then
      raise exception 'Request key already identifies another assessment draft' using errcode = 'PT409';
    end if;
    select * into draft from public.assessment_versions v
      where v.id = previous.assessment_version_id and v.course_version_id = course_draft.id;
    if not found then
      raise exception 'The assessment draft created by this request was deleted' using errcode = 'PT409';
    end if;
    return draft;
  end if;

  perform private.check_draft_revision(course_draft.draft_revision, p_expected_revision, course_draft.published_at);
  insert into public.assessments (purpose, course_id, author_id) values ('course', course_draft.course_id, actor)
    returning id into new_assessment;
  insert into public.assessment_versions
    (assessment_id, purpose, version_number, course_version_id, course_id)
  values (new_assessment, 'course', 1, course_draft.id, course_draft.course_id) returning * into draft;
  insert into private.assessment_draft_requests
    (professor_id, request_key, course_version_id, input_draft_revision, assessment_version_id)
  values (actor, p_request_key, course_draft.id, p_expected_revision, draft.id);
  return draft;
end;
$$;

create function public.create_assessment_draft(
  p_course_version_id uuid, p_expected_revision integer, p_request_key uuid
) returns public.assessment_versions language sql security invoker set search_path = '' as $$
  select private.create_assessment_draft($1, $2, $3);
$$;

revoke all on function private.create_assessment_draft(uuid, integer, uuid),
  public.create_assessment_draft(uuid, integer, uuid) from public, anon, authenticated, service_role;
grant execute on function private.create_assessment_draft(uuid, integer, uuid),
  public.create_assessment_draft(uuid, integer, uuid) to authenticated;
