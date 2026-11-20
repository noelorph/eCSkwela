-- Return only the applicant-facing explanation on an already-rejected review.
create function private.review_application_rejection_reason(target_application_id uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select explanation.reason
    from private.applicant_rejection_reasons as explanation
    join public.account_applications as application on application.id = explanation.application_id
    where application.id = target_application_id
      and application.status = 'rejected'
      and private.is_admin();
$$;

create function public.review_application_rejection_reason(target_application_id uuid)
returns text
language sql stable security invoker set search_path = '' as $$
  select private.review_application_rejection_reason(target_application_id);
$$;

revoke all on function private.review_application_rejection_reason(uuid),
  public.review_application_rejection_reason(uuid) from public, anon, authenticated, service_role;
grant execute on function private.review_application_rejection_reason(uuid),
  public.review_application_rejection_reason(uuid) to authenticated;
