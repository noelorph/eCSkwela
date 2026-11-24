-- An unconstrained text domain preserves existing names during the type change.
create domain private.profile_name as text;
revoke usage on domain private.profile_name from public, anon;

alter table public.profiles alter column full_name type private.profile_name;

create function private.normalize_profile_name(full_name text) returns text
language sql immutable strict set search_path = '' as $$
  -- Match String.prototype.trim() in the shared application schema.
  select trimmed
  from (select nullif(btrim(full_name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680'
    '\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '') as trimmed) name
  where private.profile_name_within_limit(trimmed);
$$;

create function private.profile_name_from_json(full_name json) returns private.profile_name
language plpgsql immutable strict set search_path = '' as $$
begin
  if json_typeof(full_name) is distinct from 'string' then
    raise exception 'Full name must be a string' using errcode = '23514';
  end if;
  return full_name #>> '{}';
end;
$$;

-- PostgREST discovers this cast as authenticator and applies it before text coercion.
create cast (json as private.profile_name)
  with function private.profile_name_from_json(json) as implicit;

create function private.normalize_profile_name_on_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.full_name is not null then
    new.full_name := private.normalize_profile_name(new.full_name);
    if new.full_name is null then
      raise exception 'Full name must contain 1 to 200 UTF-16 code units after trimming'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger normalize_profile_name_on_write
before insert or update of full_name on public.profiles
for each row execute function private.normalize_profile_name_on_write();

revoke all on function private.normalize_profile_name_on_write(),
  private.normalize_profile_name(text), private.profile_name_from_json(json)
  from public, anon, authenticated, service_role;
grant execute on function private.normalize_profile_name(text) to authenticated, service_role;
grant execute on function private.profile_name_from_json(json) to authenticator, authenticated, service_role;
grant execute on function private.profile_name_within_limit(text) to service_role;

create or replace function private.provision_confirmed_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  requested text := new.raw_user_meta_data ->> 'requested_role';
  applicant_name text;
begin
  if new.email_confirmed_at is null or requested is null
    or requested not in ('student', 'professor')
    or jsonb_typeof(new.raw_user_meta_data -> 'full_name') is distinct from 'string' then
    return new;
  end if;

  applicant_name := private.normalize_profile_name(new.raw_user_meta_data ->> 'full_name');
  if applicant_name is null then
    return new;
  end if;

  insert into public.profiles (id, full_name) values (new.id, applicant_name)
    on conflict (id) do nothing;
  insert into private.account_access (profile_id) values (new.id)
    on conflict (profile_id) do nothing;
  insert into public.account_applications (profile_id, requested_role)
    select new.id, requested
    where exists (
      select 1 from private.account_access
      where profile_id = new.id and approval_status = 'pending'
    )
    on conflict (profile_id) do nothing;
  return new;
end;
$$;

-- Keep the named RPC's JSON shape and validate the field before trusted setup.
drop function public.assign_administrator(uuid, text, text, uuid, uuid, text, uuid);

create function public.assign_administrator(
  target_id uuid, full_name json, assignment_reason text, verified_factor_id uuid, setup_session_id uuid,
  expected_email text, setup_authorization_id uuid
) returns uuid
language sql security invoker set search_path = '' as $$
  select private.assign_administrator(
    target_id, private.normalize_profile_name(private.profile_name_from_json(full_name)), assignment_reason,
    verified_factor_id, setup_session_id, expected_email, setup_authorization_id
  );
$$;

revoke all on function public.assign_administrator(uuid, json, text, uuid, uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.assign_administrator(uuid, json, text, uuid, uuid, text, uuid) to service_role;

notify pgrst, 'reload schema';
