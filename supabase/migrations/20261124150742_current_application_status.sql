-- Use the same statement snapshot for the application, access state and rejection reason.
create function public.current_application_status()
returns table (requested_role text, status text, approved_role text, rejection_reason text)
language sql stable security invoker set search_path = '' as $$
  select application.requested_role,
         application.status,
         case when application.status = 'approved' then access.state end,
         case when application.status = 'rejected' then private.applicant_rejection_reason() end
  from public.account_applications as application
  cross join (select private.sign_in_access_state() as state) as access
  where application.profile_id = (select auth.uid())
    and (
      (application.status in ('pending', 'rejected') and application.status = access.state)
      or (
        application.status = 'approved'
        and access.state in ('student', 'professor')
        and access.state = application.requested_role
      )
    );
$$;

revoke all on function public.current_application_status() from public, anon, authenticated, service_role;
grant execute on function public.current_application_status() to authenticated;
