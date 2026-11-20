drop function public.decide_application(uuid, text, text);
revoke execute on function private.decide_application(uuid, text, text)
  from public, anon, authenticated, service_role;

-- The project owner registers confirmed Auth user IDs through trusted database setup.
-- Operators do not need an application role, so this also supports the first administrator.
create table private.administrator_provisioning_operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table private.administrator_setup_authorizations (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references private.administrator_provisioning_operators(user_id) on delete cascade,
  operator_session_id uuid not null references auth.sessions(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  expires_at timestamptz not null
);

create index administrator_setup_authorizations_operator_idx
  on private.administrator_setup_authorizations (operator_id);
create index administrator_setup_authorizations_session_idx
  on private.administrator_setup_authorizations (operator_session_id);
create index administrator_setup_authorizations_target_idx
  on private.administrator_setup_authorizations (target_id);

alter table private.administrator_provisioning_operators enable row level security;
alter table private.administrator_setup_authorizations enable row level security;
revoke all on private.administrator_provisioning_operators, private.administrator_setup_authorizations
  from public, anon, authenticated, service_role;

-- Enforce attribution on new assignments while retaining historical audit rows.
alter table private.audit_events add constraint administrator_assignment_requires_actor
  check (action <> 'assign_administrator' or actor_id is not null) not valid;

create function private.authorize_administrator_setup(target_id uuid, assignment_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  operator_session_id uuid;
  setup_status text;
  authorization_id uuid;
begin
  if not private.has_live_session() or not exists (
    select 1 from private.administrator_provisioning_operators where user_id = auth.uid()
  ) then
    raise insufficient_privilege;
  end if;

  if nullif(btrim(assignment_reason), '') is null then
    raise exception 'Setup reference is required' using errcode = '22023';
  end if;

  setup_status := private.administrator_setup_status(target_id);
  if setup_status is distinct from 'eligible' then
    return jsonb_build_object('status', setup_status);
  end if;

  operator_session_id := (auth.jwt() ->> 'session_id')::uuid;
  delete from private.administrator_setup_authorizations as ticket
    where ticket.operator_session_id = authorize_administrator_setup.operator_session_id
      and ticket.expires_at <= now();

  insert into private.administrator_setup_authorizations
    (operator_id, operator_session_id, target_id, reason, expires_at)
  values (auth.uid(), operator_session_id, target_id, btrim(assignment_reason), now() + interval '15 minutes')
  returning id into authorization_id;
  return jsonb_build_object('status', setup_status, 'authorization_id', authorization_id);
end;
$$;

create function public.authorize_administrator_setup(target_id uuid, assignment_reason text) returns jsonb
language sql security invoker set search_path = '' as $$
  select private.authorize_administrator_setup(target_id, assignment_reason);
$$;

revoke all on function private.authorize_administrator_setup(uuid, text), public.authorize_administrator_setup(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.authorize_administrator_setup(uuid, text), public.authorize_administrator_setup(uuid, text)
  to authenticated;

drop function public.assign_administrator(uuid, text, text, uuid, uuid, text);
drop function private.assign_administrator(uuid, text, text, uuid, uuid, text);

create function private.assign_administrator(
  target_id uuid, full_name text, assignment_reason text, verified_factor_id uuid, setup_session_id uuid,
  expected_email text, setup_authorization_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  setup_status text;
  operator_id uuid;
begin
  if nullif(btrim(full_name), '') is null or nullif(btrim(assignment_reason), '') is null then
    raise exception 'Name and reason are required' using errcode = '22023';
  end if;

  perform 1 from auth.users
    where id = target_id and email_confirmed_at is not null and lower(email) = expected_email for no key update;
  if not found then
    raise exception 'Verified identity required' using errcode = '22023';
  end if;

  -- Lock the live authorization's parents before consuming it.
  select ticket.operator_id into operator_id
  from private.administrator_setup_authorizations as ticket
  join private.administrator_provisioning_operators as op on op.user_id = ticket.operator_id
  join auth.sessions as session on session.id = ticket.operator_session_id
    and session.user_id = op.user_id
  join auth.users as identity on identity.id = op.user_id
  where ticket.id = setup_authorization_id
    and ticket.target_id = assign_administrator.target_id
    and ticket.reason = btrim(assignment_reason)
    and ticket.expires_at > now()
    and identity.email_confirmed_at is not null
    and (session.not_after is null or session.not_after > now())
  for share of op, session;
  if not found then
    raise insufficient_privilege;
  end if;

  delete from private.administrator_setup_authorizations where id = setup_authorization_id;
  if not found then
    raise insufficient_privilege;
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
    values (operator_id, 'assign_administrator', 'profile', target_id, btrim(assignment_reason),
      jsonb_build_object('factor_id', verified_factor_id));
  return target_id;
end;
$$;

create function public.assign_administrator(
  target_id uuid, full_name text, assignment_reason text, verified_factor_id uuid, setup_session_id uuid,
  expected_email text, setup_authorization_id uuid
) returns uuid
language sql security invoker set search_path = '' as $$
  select private.assign_administrator(
    target_id, full_name, assignment_reason, verified_factor_id, setup_session_id, expected_email, setup_authorization_id
  );
$$;

revoke all on function private.assign_administrator(uuid, text, text, uuid, uuid, text, uuid),
  public.assign_administrator(uuid, text, text, uuid, uuid, text, uuid) from public, anon, authenticated, service_role;
grant execute on function private.assign_administrator(uuid, text, text, uuid, uuid, text, uuid),
  public.assign_administrator(uuid, text, text, uuid, uuid, text, uuid) to service_role;
