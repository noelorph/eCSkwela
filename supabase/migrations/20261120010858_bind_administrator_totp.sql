alter table private.account_access add column administrator_factor_id uuid;

-- Earlier assignments have no trusted enrollment evidence.
with unbound as (
  update private.account_access
  set role = null, approval_status = 'pending'
  where role = 'admin'
  returning profile_id
)
insert into private.audit_events (action, target_type, target_id, reason)
select 'require_administrator_reenrollment', 'profile', profile_id, 'No trusted factor was recorded'
from unbound;

alter table private.account_access add constraint administrator_role_requires_factor
  check ((administrator_factor_id is not null) = coalesce(role = 'admin', false));

drop function public.assign_administrator(uuid, text, text);
drop function private.assign_administrator(uuid, text, text);

create function private.administrator_setup_status(target_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when account.profile_id is null then 'eligible'
    when account.account_status <> 'active' then 'ineligible'
    when account.role = 'admin' then case when exists (
      select 1 from auth.mfa_factors as factor
      where factor.id = account.administrator_factor_id and factor.user_id = account.profile_id
        and factor.factor_type = 'totp' and factor.status = 'verified'
    ) then 'assigned' else 'ineligible' end
    when account.approval_status = 'pending'
      and not exists (select 1 from public.account_applications where profile_id = target_id)
      and exists (
        select 1 from private.audit_events as event where event.action = 'require_administrator_reenrollment'
          and event.target_type = 'profile' and event.target_id = administrator_setup_status.target_id
      ) then 'eligible'
    else 'ineligible'
  end
  from auth.users as identity
  left join private.account_access as account on account.profile_id = identity.id
  where identity.id = target_id and identity.email_confirmed_at is not null;
$$;

create function public.administrator_setup_status(target_id uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select private.administrator_setup_status(target_id);
$$;

revoke all on function private.administrator_setup_status(uuid), public.administrator_setup_status(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.administrator_setup_status(uuid), public.administrator_setup_status(uuid) to service_role;

create function private.assign_administrator(
  target_id uuid, full_name text, assignment_reason text, verified_factor_id uuid, setup_session_id uuid,
  expected_email text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  setup_status text;
begin
  if nullif(btrim(full_name), '') is null or nullif(btrim(assignment_reason), '') is null then
    raise exception 'Name and reason are required' using errcode = '22023';
  end if;
  perform 1 from auth.users
    where id = target_id and email_confirmed_at is not null and lower(email) = expected_email for update;
  if not found then
    raise exception 'Verified identity required' using errcode = '22023';
  end if;
  perform 1 from private.account_access where profile_id = target_id for update;
  setup_status := private.administrator_setup_status(target_id);
  if setup_status not in ('eligible', 'assigned') or setup_status is null then
    raise exception 'Identity already has application access' using errcode = '23505';
  end if;

  perform 1 from auth.mfa_factors as factor
  join auth.sessions as session on session.factor_id = factor.id and session.user_id = factor.user_id
  where factor.id = verified_factor_id and factor.user_id = target_id
    and factor.factor_type = 'totp' and factor.status = 'verified'
    and session.id = setup_session_id and session.aal = 'aal2'
    and (session.not_after is null or session.not_after > now())
  for share of factor, session;
  if not found then
    raise exception 'Verified setup factor and session required' using errcode = '22023';
  end if;

  if setup_status = 'assigned' then
    if exists (
      select 1 from private.account_access where profile_id = target_id and administrator_factor_id = verified_factor_id
    ) then
      return target_id;
    end if;
    raise exception 'Identity already has a bound administrator factor' using errcode = '23505';
  end if;

  insert into public.profiles (id, full_name) values (target_id, btrim(full_name))
    on conflict (id) do nothing;
  update private.account_access
    set role = 'admin', approval_status = 'approved', administrator_factor_id = verified_factor_id
    where profile_id = target_id;
  if not found then
    insert into private.account_access (profile_id, role, approval_status, administrator_factor_id)
      values (target_id, 'admin', 'approved', verified_factor_id);
  end if;
  insert into private.audit_events (actor_id, action, target_type, target_id, reason, metadata)
    values (null, 'assign_administrator', 'profile', target_id, btrim(assignment_reason),
      jsonb_build_object('factor_id', verified_factor_id));
  return target_id;
end;
$$;

create function public.assign_administrator(
  target_id uuid, full_name text, assignment_reason text, verified_factor_id uuid, setup_session_id uuid,
  expected_email text
) returns uuid
language sql security invoker set search_path = '' as $$
  select private.assign_administrator(
    target_id, full_name, assignment_reason, verified_factor_id, setup_session_id, expected_email
  );
$$;

revoke all on function private.assign_administrator(uuid, text, text, uuid, uuid, text),
  public.assign_administrator(uuid, text, text, uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.assign_administrator(uuid, text, text, uuid, uuid, text),
  public.assign_administrator(uuid, text, text, uuid, uuid, text) to service_role;

create function private.current_administrator_factor() returns uuid
language sql stable security definer set search_path = '' as $$
  select factor.id
  from private.account_access as account
  join auth.mfa_factors as factor on factor.id = account.administrator_factor_id and factor.user_id = account.profile_id
  where account.profile_id = auth.uid() and private.has_live_session()
    and account.role = 'admin' and account.approval_status = 'approved' and account.account_status = 'active'
    and factor.factor_type = 'totp' and factor.status = 'verified';
$$;

create function public.current_administrator_factor() returns uuid
language sql stable security invoker set search_path = '' as $$
  select private.current_administrator_factor();
$$;

revoke all on function private.current_administrator_factor(), public.current_administrator_factor()
  from public, anon, authenticated, service_role;
grant execute on function private.current_administrator_factor(), public.current_administrator_factor() to authenticated;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false) and exists (
    select 1 from auth.sessions as session
    where session.user_id = auth.uid()
      and session.id = case
        when auth.jwt() ->> 'session_id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then (auth.jwt() ->> 'session_id')::uuid
      end
      and session.aal = 'aal2'
      and session.factor_id = (select private.current_administrator_factor())
  );
$$;

create or replace function private.current_access_role() returns text
language sql stable security definer set search_path = '' as $$
  select access.role
  from private.account_access as access
  where access.profile_id = auth.uid()
    and access.approval_status = 'approved'
    and access.account_status = 'active'
    and private.has_live_session()
    and (access.role in ('student', 'professor') or (access.role = 'admin' and private.is_admin()));
$$;

create or replace function private.sign_in_access_state() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when account.account_status <> 'active' then 'restricted'
    when account.approval_status = 'pending' and not exists (
      select 1 from public.account_applications where profile_id = account.profile_id
    ) then 'restricted'
    when account.approval_status in ('pending', 'rejected') then account.approval_status
    when account.approval_status = 'approved' and account.role = 'admin' then
      case when private.is_admin() then 'admin' else 'mfa_required' end
    when account.approval_status = 'approved' and account.role in ('student', 'professor')
      then account.role
  end
  from private.account_access as account
  where account.profile_id = auth.uid() and private.has_live_session();
$$;
