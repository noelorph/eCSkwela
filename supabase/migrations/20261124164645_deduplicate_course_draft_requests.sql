-- Keep the receipt after a draft is deleted so an uncertain retry cannot recreate it.
create table private.course_draft_requests (
  professor_id uuid not null references public.profiles (id) on delete cascade,
  request_key uuid not null,
  input_fingerprint bytea not null,
  course_version_id uuid not null,
  primary key (professor_id, request_key)
);

alter table private.course_draft_requests enable row level security;
revoke all on private.course_draft_requests from public, anon, authenticated, service_role;

create function private.create_course_draft(p_title text, p_format text, p_request_key uuid)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  fingerprint bytea := sha256(convert_to(jsonb_build_array(p_title, p_format)::text, 'UTF8'));
  previous private.course_draft_requests;
  draft public.course_versions;
begin
  if p_request_key is null then
    raise exception 'A course draft request key is required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(actor::text || '/' || p_request_key::text, 5250204));
  select * into previous from private.course_draft_requests r
    where r.professor_id = actor and r.request_key = p_request_key;
  if found then
    if previous.input_fingerprint is distinct from fingerprint then
      raise exception 'Request key already identifies a different course creation' using errcode = 'PT409';
    end if;
    select v.* into draft
      from public.course_versions v join public.courses c on c.id = v.course_id
      where v.id = previous.course_version_id and v.version_number = 1 and c.professor_id = actor;
    if not found then
      raise exception 'The course draft created by this request is no longer available' using errcode = 'PT409';
    end if;
    return draft;
  end if;

  draft := private.create_course_draft(p_title, p_format);
  insert into private.course_draft_requests (professor_id, request_key, input_fingerprint, course_version_id)
    values (actor, p_request_key, fingerprint, draft.id);
  return draft;
end;
$$;

create function public.create_course_draft(p_title text, p_format text, p_request_key uuid)
returns public.course_versions language sql security invoker set search_path = '' as $$
  select private.create_course_draft($1, $2, $3);
$$;

revoke all on function private.create_course_draft(text, text, uuid), public.create_course_draft(text, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.create_course_draft(text, text, uuid), public.create_course_draft(text, text, uuid)
  to authenticated;
