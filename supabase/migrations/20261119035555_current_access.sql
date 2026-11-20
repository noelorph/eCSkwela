-- Return only the signed-in caller's currently usable role.
create function private.current_access_role() returns text
language sql stable security definer set search_path = '' as $$
  select access.role
  from private.account_access as access
  where access.profile_id = auth.uid()
    and access.approval_status = 'approved'
    and access.account_status = 'active'
    and private.has_live_session()
    and (
      access.role in ('student', 'professor')
      or (access.role = 'admin' and auth.jwt() ->> 'aal' = 'aal2')
    );
$$;

create function public.current_access_role() returns text
language sql stable security invoker set search_path = '' as $$
  select private.current_access_role();
$$;

revoke all on function private.current_access_role(), public.current_access_role()
  from public, anon, authenticated, service_role;
grant execute on function private.current_access_role(), public.current_access_role()
  to authenticated;
