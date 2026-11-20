create or replace function private.authorize_administrator_setup(target_id uuid, assignment_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller_session_id uuid;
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

  caller_session_id := (auth.jwt() ->> 'session_id')::uuid;
  delete from private.administrator_setup_authorizations as ticket
    where ticket.operator_session_id = caller_session_id
      and ticket.expires_at <= now();

  insert into private.administrator_setup_authorizations
    (operator_id, operator_session_id, target_id, reason, expires_at)
  values (auth.uid(), caller_session_id, target_id, btrim(assignment_reason), now() + interval '15 minutes')
  returning id into authorization_id;
  return jsonb_build_object('status', setup_status, 'authorization_id', authorization_id);
end;
$$;
