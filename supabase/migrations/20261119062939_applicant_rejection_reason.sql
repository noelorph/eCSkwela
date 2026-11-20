-- Store the reason entered in the applicant-facing rejection form separately
-- from private review history. Existing decisions keep the fallback copy.
create table private.applicant_rejection_reasons (
  application_id uuid primary key references public.account_applications (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 500)
);

alter table private.applicant_rejection_reasons enable row level security;
revoke all on private.applicant_rejection_reasons from public, anon, authenticated, service_role;

create or replace function private.review_application_decision(
  application_id uuid,
  decision text,
  decision_reason text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  previous_status text;
  result public.account_applications;
begin
  if not private.is_admin() then
    raise insufficient_privilege;
  end if;

  select application.status into strict previous_status
    from public.account_applications as application
    where application.id = application_id for update;
  if previous_status = 'pending' and decision = 'rejected'
    and coalesce(char_length(btrim(decision_reason)), 0) not between 1 and 500 then
    raise exception 'Invalid applicant rejection reason' using errcode = '22023';
  end if;

  result := private.decide_application(application_id, decision, decision_reason);
  if previous_status = 'pending' and result.status = 'rejected' then
    insert into private.applicant_rejection_reasons (application_id, reason)
      values (result.id, btrim(decision_reason));
  end if;

  return jsonb_build_object('status', result.status, 'applied', previous_status = 'pending');
end;
$$;

create function private.applicant_rejection_reason() returns text
language sql stable security definer set search_path = '' as $$
  select explanation.reason
    from public.account_applications as application
    join private.applicant_rejection_reasons as explanation
      on explanation.application_id = application.id
    where application.profile_id = auth.uid()
      and application.status = 'rejected'
      and private.sign_in_access_state() = 'rejected';
$$;

create function public.applicant_rejection_reason() returns text
language sql stable security invoker set search_path = '' as $$
  select private.applicant_rejection_reason();
$$;

revoke all on function private.applicant_rejection_reason(), public.applicant_rejection_reason()
  from public, anon, authenticated, service_role;
grant execute on function private.applicant_rejection_reason(), public.applicant_rejection_reason()
  to authenticated;
