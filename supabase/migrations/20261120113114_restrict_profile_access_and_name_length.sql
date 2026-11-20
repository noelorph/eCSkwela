alter policy read_own_profile on public.profiles
using ((select private.current_access_role()) is not null and id = (select auth.uid()));

alter policy edit_own_profile on public.profiles
using ((select private.current_access_role()) is not null and id = (select auth.uid()))
with check ((select private.current_access_role()) is not null and id = (select auth.uid()));

create function private.profile_name_within_limit(full_name text) returns boolean
language sql immutable strict set search_path = '' as $$
  -- Supplementary code points count as two UTF-16 code units in app validation.
  select char_length(full_name) + regexp_count(full_name collate "C", U&'[\+010000-\+10FFFF]') <= 200;
$$;

revoke all on function private.profile_name_within_limit(text) from public, anon, authenticated, service_role;
grant execute on function private.profile_name_within_limit(text) to authenticated;

alter table public.profiles
add constraint profiles_full_name_length_check
check (private.profile_name_within_limit(full_name));

create or replace function private.provision_confirmed_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  requested text := new.raw_user_meta_data ->> 'requested_role';
  applicant_name text := btrim(new.raw_user_meta_data ->> 'full_name');
begin
  if new.email_confirmed_at is null or requested is null
    or requested not in ('student', 'professor')
    or applicant_name is null or applicant_name = ''
    or not private.profile_name_within_limit(applicant_name) then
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
