-- Expose a single routing state for the caller's own verified, live session.
create function private.sign_in_access_state() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when account.account_status <> 'active' then 'restricted'
    when account.approval_status in ('pending', 'rejected') then account.approval_status
    when account.approval_status = 'approved' and account.role = 'admin' then
      case when auth.jwt() ->> 'aal' = 'aal2' then 'admin' else 'mfa_required' end
    when account.approval_status = 'approved' and account.role in ('student', 'professor')
      then account.role
  end
  from private.account_access as account
  where account.profile_id = auth.uid() and private.has_live_session();
$$;

create function public.sign_in_access_state() returns text
language sql stable security invoker set search_path = '' as $$
  select private.sign_in_access_state();
$$;

revoke all on function private.sign_in_access_state(), public.sign_in_access_state()
  from public, anon, authenticated, service_role;
grant execute on function private.sign_in_access_state(), public.sign_in_access_state()
  to authenticated;
