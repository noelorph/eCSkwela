create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (btrim(full_name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table private.account_access (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  role text check (role in ('student', 'professor', 'admin')),
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended', 'deactivated')),
  updated_at timestamptz not null default now(),
  check ((approval_status = 'approved') = (role is not null))
);

create table public.account_applications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  requested_role text not null check (requested_role in ('student', 'professor')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  )
);

create table private.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  target_type text not null,
  target_id uuid not null,
  reason text not null check (btrim(reason) <> ''),
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index account_applications_status_created_idx on public.account_applications (status, created_at);
create index audit_events_target_idx on private.audit_events (target_type, target_id);

alter table public.profiles enable row level security;
alter table public.account_applications enable row level security;
alter table private.account_access enable row level security;
alter table private.audit_events enable row level security;

revoke all on public.profiles, public.account_applications from public, anon, authenticated, service_role;
revoke all on private.account_access, private.audit_events from public, anon, authenticated, service_role;
grant select on public.profiles, public.account_applications to authenticated;
grant update (full_name) on public.profiles to authenticated;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
for each row execute function private.touch_updated_at();
create trigger account_access_touch before update on private.account_access
for each row execute function private.touch_updated_at();

create function private.provision_confirmed_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  requested text := new.raw_user_meta_data ->> 'requested_role';
  applicant_name text := btrim(new.raw_user_meta_data ->> 'full_name');
begin
  if new.email_confirmed_at is null or requested is null
    or requested not in ('student', 'professor')
    or applicant_name is null or applicant_name = '' then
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

create trigger provision_confirmed_user
after insert or update of email_confirmed_at on auth.users
for each row execute function private.provision_confirmed_user();

create function private.has_live_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions as s
    join auth.users as u on u.id = s.user_id
    where s.user_id = auth.uid()
      and s.id = case
        when auth.jwt() ->> 'session_id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then (auth.jwt() ->> 'session_id')::uuid
      end
      and u.email_confirmed_at is not null
      and (s.not_after is null or s.not_after > now())
  );
$$;

create function private.has_active_identity() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_live_session() and exists (
    select 1 from private.account_access
    where profile_id = auth.uid() and account_status = 'active'
  );
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
    and private.has_live_session() and exists (
      select 1 from private.account_access
      where profile_id = auth.uid() and role = 'admin'
        and approval_status = 'approved' and account_status = 'active'
    );
$$;

create policy read_own_profile on public.profiles for select to authenticated
using ((select private.has_active_identity()) and id = (select auth.uid()));
create policy edit_own_profile on public.profiles for update to authenticated
using ((select private.has_active_identity()) and id = (select auth.uid()))
with check ((select private.has_active_identity()) and id = (select auth.uid()));
create policy read_application on public.account_applications for select to authenticated
using (
  ((select private.has_active_identity()) and profile_id = (select auth.uid()))
  or (select private.is_admin())
);

create function private.decide_application(application_id uuid, decision text, decision_reason text)
returns public.account_applications
language plpgsql security definer set search_path = '' as $$
declare
  application public.account_applications;
begin
  if not private.is_admin() then
    raise insufficient_privilege;
  end if;
  if decision is null or decision not in ('approved', 'rejected')
    or nullif(btrim(decision_reason), '') is null then
    raise exception 'Invalid application decision' using errcode = '22023';
  end if;

  select * into strict application from public.account_applications
    where id = application_id for update;
  if application.status <> 'pending' then
    return application;
  end if;

  update private.account_access
    set approval_status = decision,
        role = case when decision = 'approved' then application.requested_role end
    where profile_id = application.profile_id
      and approval_status = 'pending' and account_status = 'active';
  if not found then
    raise exception 'Application access is inconsistent' using errcode = '23514';
  end if;

  update public.account_applications
    set status = decision, reviewed_by = auth.uid(), reviewed_at = now()
    where id = application_id returning * into application;

  insert into private.audit_events (actor_id, action, target_type, target_id, reason)
    values (auth.uid(), decision, 'account_application', application_id, btrim(decision_reason));
  return application;
end;
$$;

create function private.assign_administrator(target_id uuid, full_name text, assignment_reason text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  existing private.account_access;
begin
  if nullif(btrim(full_name), '') is null or nullif(btrim(assignment_reason), '') is null then
    raise exception 'Name and reason are required' using errcode = '22023';
  end if;
  perform 1 from auth.users where id = target_id and email_confirmed_at is not null for update;
  if not found then
    raise exception 'Verified identity required' using errcode = '22023';
  end if;

  select * into existing from private.account_access where profile_id = target_id for update;
  if found then
    if existing.role = 'admin' and existing.approval_status = 'approved'
      and existing.account_status = 'active' then
      return target_id;
    end if;
    raise exception 'Identity already has application access' using errcode = '23505';
  end if;

  insert into public.profiles (id, full_name) values (target_id, btrim(full_name))
    on conflict (id) do nothing;
  insert into private.account_access (profile_id, role, approval_status)
    values (target_id, 'admin', 'approved');
  insert into private.audit_events (actor_id, action, target_type, target_id, reason)
    values (null, 'assign_administrator', 'profile', target_id, btrim(assignment_reason));
  return target_id;
end;
$$;

create function public.decide_application(application_id uuid, decision text, decision_reason text)
returns public.account_applications
language sql security invoker set search_path = '' as $$
  select private.decide_application(application_id, decision, decision_reason);
$$;

create function public.assign_administrator(target_id uuid, full_name text, assignment_reason text)
returns uuid
language sql security invoker set search_path = '' as $$
  select private.assign_administrator(target_id, full_name, assignment_reason);
$$;

revoke all on function private.touch_updated_at(), private.provision_confirmed_user(),
  private.has_live_session(), private.has_active_identity(), private.is_admin(),
  private.decide_application(uuid, text, text), private.assign_administrator(uuid, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.decide_application(uuid, text, text),
  public.assign_administrator(uuid, text, text) from public, anon, authenticated, service_role;
grant usage on schema private to authenticated, service_role;
grant execute on function private.has_active_identity(), private.is_admin(),
  private.decide_application(uuid, text, text),
  public.decide_application(uuid, text, text) to authenticated;
grant execute on function private.assign_administrator(uuid, text, text),
  public.assign_administrator(uuid, text, text) to service_role;
