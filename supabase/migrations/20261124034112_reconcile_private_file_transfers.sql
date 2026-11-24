-- Keep receipt identities after a draft is removed so an expired upload can still be reconciled.
create table private.course_file_uploads (
  id uuid primary key,
  owner_id uuid not null,
  course_version_id uuid not null,
  kind text not null,
  object_key text not null unique,
  original_filename text not null check (length(btrim(original_filename)) between 1 and 255),
  media_type text not null,
  byte_size integer not null check (byte_size > 0),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  next_cleanup_at timestamptz not null,
  retired_at timestamptz,
  committed_at timestamptz,
  check (retired_at is null or committed_at is null),
  check (
    (kind = 'document' and byte_size <= 10485760 and media_type in (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ) and object_key = owner_id::text || '/' || id::text)
    or (byte_size <= 26214400
      and ((kind = 'video' and media_type = 'video/mp4') or (kind = 'caption' and media_type = 'text/vtt'))
      and object_key ~ '^media/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      and substring(object_key from 7) not in (id::text, owner_id::text))
  )
);

create unique index course_file_uploads_current_idx on private.course_file_uploads (
  owner_id, course_version_id, kind, original_filename, media_type, byte_size, content_sha256
) where retired_at is null;
create index course_file_uploads_cleanup_idx on private.course_file_uploads (next_cleanup_at, id)
  where committed_at is null;
alter table private.course_file_uploads enable row level security;
revoke all on private.course_file_uploads from public, anon, authenticated, service_role;

create function private.require_course_file_session(p_owner_id uuid, p_session_id uuid)
returns void language plpgsql set search_path = '' as $$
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
end;
$$;

create function private.require_editable_upload_draft(p_owner_id uuid, p_version_id uuid, p_kind text)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.courses c where c.professor_id = p_owner_id and c.id = (
    select v.course_id from public.course_versions v where v.id = p_version_id
  ) and c.availability in ('draft', 'published') for share of c;
  if not found then raise exception 'Course draft is unavailable' using errcode = '42501'; end if;
  perform 1 from public.course_versions where id = p_version_id and published_at is null
    and format = case when p_kind = 'document' then 'text' else 'video' end for share;
  if not found then raise exception 'Course draft is unavailable' using errcode = '42501'; end if;
end;
$$;

create function public.begin_course_file_upload(
  p_owner_id uuid, p_session_id uuid, p_version_id uuid, p_kind text, p_original_filename text,
  p_media_type text, p_byte_size integer, p_content_sha256 text
) returns table(file_id uuid, object_key text, committed boolean)
language plpgsql security definer set search_path = '' as $$
declare
  receipt private.course_file_uploads;
  new_id uuid := gen_random_uuid();
  started_at timestamptz;
  deadline timestamptz;
begin
  perform private.require_course_file_session(p_owner_id, p_session_id);
  perform private.require_editable_upload_draft(p_owner_id, p_version_id, p_kind);
  perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(
    p_owner_id, p_version_id, p_kind, p_original_filename, p_media_type, p_byte_size, p_content_sha256
  )::text, 5250310));
  select * into receipt from private.course_file_uploads u
    where u.owner_id = p_owner_id and u.course_version_id = p_version_id and u.kind = p_kind
      and u.original_filename = p_original_filename and u.media_type = p_media_type
      and u.byte_size = p_byte_size and u.content_sha256 = p_content_sha256 and u.retired_at is null
    for update;
  started_at := clock_timestamp();
  deadline := started_at + interval '10 minutes';

  if receipt.committed_at is not null then
    return query select receipt.id, receipt.object_key, exists (
      select 1 from public.source_files f join storage.objects o
        on o.bucket_id = f.bucket_id and o.name = f.object_key
      where f.id = receipt.id and f.object_key = receipt.object_key
    );
  elsif receipt.expires_at > started_at then
    update private.course_file_uploads u set expires_at = deadline, next_cleanup_at = deadline where u.id = receipt.id;
    return query select receipt.id, receipt.object_key, false;
  else
    -- A superseded key stays retired even if the first provider write completes late.
    update private.course_file_uploads u set retired_at = started_at where u.id = receipt.id;
    insert into private.course_file_uploads (
      id, owner_id, course_version_id, kind, object_key, original_filename, media_type, byte_size,
      content_sha256, expires_at, next_cleanup_at
    ) values (
      new_id, p_owner_id, p_version_id, p_kind,
      case when p_kind = 'document' then p_owner_id::text || '/' || new_id::text
        else 'media/' || gen_random_uuid()::text end,
      p_original_filename, p_media_type, p_byte_size, p_content_sha256, deadline, deadline
    ) returning * into receipt;
    return query select receipt.id, receipt.object_key, false;
  end if;
end;
$$;

create or replace function private.finalize_course_file(
  p_id uuid, p_owner_id uuid, p_session_id uuid, p_version_id uuid,
  p_kind text, p_original_filename text, p_media_type text, p_byte_size integer, p_object_key text
) returns uuid language plpgsql set search_path = '' as $$
declare
  committed public.source_files;
  receipt private.course_file_uploads;
begin
  perform private.require_course_file_session(p_owner_id, p_session_id);
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 5250303));
  if not exists (
    select 1 from storage.objects where bucket_id = 'private-course-files' and name = p_object_key
  ) then raise exception 'Uploaded object is unavailable' using errcode = '23503'; end if;
  select * into committed from public.source_files where id = p_id;
  if found then
    if (committed.owner_id, committed.kind, committed.original_filename, committed.media_type, committed.byte_size,
      committed.media_version_id, committed.object_key) is distinct from
      (p_owner_id, p_kind, p_original_filename, p_media_type, p_byte_size,
        case when p_kind <> 'document' then p_version_id end, p_object_key)
    then raise exception 'File identity already has different metadata' using errcode = 'PT409'; end if;
    return committed.id;
  end if;

  -- Begin and finalize acquire editable course and version locks before the receipt lock.
  perform private.require_editable_upload_draft(p_owner_id, p_version_id, p_kind);
  select * into receipt from private.course_file_uploads u
    where u.id = p_id for update;
  if found then
    if (receipt.owner_id, receipt.course_version_id, receipt.kind, receipt.original_filename,
      receipt.media_type, receipt.byte_size, receipt.object_key) is distinct from
      (p_owner_id, p_version_id, p_kind, p_original_filename, p_media_type, p_byte_size, p_object_key)
      or receipt.retired_at is not null
      or (receipt.committed_at is null and receipt.expires_at <= clock_timestamp())
    then raise exception 'Upload receipt expired or has different metadata' using errcode = 'PT409'; end if;
  elsif exists (select 1 from private.course_file_uploads u where u.object_key = p_object_key) then
    raise exception 'File identity already has different metadata' using errcode = 'PT409';
  end if;

  insert into public.source_files (id, owner_id, kind, object_key, original_filename, media_type, byte_size, media_version_id)
  values (p_id, p_owner_id, p_kind, p_object_key, p_original_filename, p_media_type, p_byte_size,
    case when p_kind <> 'document' then p_version_id end);
  update private.course_file_uploads u set committed_at = coalesce(u.committed_at, clock_timestamp())
    where u.id = p_id;
  return p_id;
end;
$$;

create function public.claim_expired_course_file_uploads()
returns table(object_key text) language sql security definer set search_path = '' as $$
  with due as (
    select u.id from private.course_file_uploads u
    where u.committed_at is null and u.expires_at <= statement_timestamp()
      and u.next_cleanup_at <= statement_timestamp()
      and exists (
        select 1 from storage.objects o where o.bucket_id = 'private-course-files' and o.name = u.object_key
      )
      and not exists (
        select 1 from public.source_files f where f.bucket_id = 'private-course-files' and f.object_key = u.object_key
      )
    order by u.next_cleanup_at, u.id limit 20 for update of u skip locked
  )
  update private.course_file_uploads u
    set retired_at = coalesce(u.retired_at, statement_timestamp()),
        next_cleanup_at = statement_timestamp() + interval '1 minute'
    from due where u.id = due.id
  returning u.object_key;
$$;

revoke all on function private.require_course_file_session(uuid, uuid),
  private.require_editable_upload_draft(uuid, uuid, text),
  public.begin_course_file_upload(uuid, uuid, uuid, text, text, text, integer, text),
  public.claim_expired_course_file_uploads()
from public, anon, authenticated, service_role;
grant execute on function public.begin_course_file_upload(uuid, uuid, uuid, text, text, text, integer, text),
  public.claim_expired_course_file_uploads() to service_role;
