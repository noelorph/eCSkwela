-- Administrative review can read only the fields required to decide an application.
create function private.review_applications(application_id uuid, page_offset integer)
returns table (
  id uuid,
  full_name text,
  email text,
  requested_role text,
  status text,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select application.id, profile.full_name, identity.email::text,
    application.requested_role, application.status, application.created_at
  from public.account_applications as application
  join public.profiles as profile on profile.id = application.profile_id
  join auth.users as identity on identity.id = profile.id
  where private.is_admin()
    and (
      (application_id is null and application.status = 'pending')
      or application.id = application_id
    )
  order by application.created_at, application.id
  limit 51
  offset greatest(coalesce(page_offset, 0), 0);
$$;

create function public.review_applications(application_id uuid default null, page_offset integer default 0)
returns table (
  id uuid,
  full_name text,
  email text,
  requested_role text,
  status text,
  created_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  select * from private.review_applications(application_id, page_offset);
$$;

-- Acquire the same row lock before calling the existing atomic decision routine
-- so the application can distinguish an applied decision from a recorded one.
create function private.review_application_decision(application_id uuid, decision text, decision_reason text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  previous_status text;
  result public.account_applications;
begin
  if not private.is_admin() then
    raise insufficient_privilege;
  end if;

  select application.status into strict previous_status from public.account_applications as application
    where application.id = application_id for update;
  result := private.decide_application(application_id, decision, decision_reason);

  return jsonb_build_object('status', result.status, 'applied', previous_status = 'pending');
end;
$$;

create function public.review_application_decision(application_id uuid, decision text, decision_reason text)
returns jsonb
language sql security invoker set search_path = '' as $$
  select private.review_application_decision(application_id, decision, decision_reason);
$$;

revoke all on function private.review_applications(uuid, integer), public.review_applications(uuid, integer),
  private.review_application_decision(uuid, text, text), public.review_application_decision(uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function private.review_applications(uuid, integer), public.review_applications(uuid, integer),
  private.review_application_decision(uuid, text, text), public.review_application_decision(uuid, text, text)
  to authenticated;
