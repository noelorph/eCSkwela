-- Sign-out needs to verify the caller's Auth session independently of application access.
create function private.current_auth_session_is_live() returns boolean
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

create function public.current_auth_session_is_live() returns boolean
language sql stable security invoker set search_path = '' as $$
  select private.current_auth_session_is_live();
$$;

revoke all on function private.current_auth_session_is_live(), public.current_auth_session_is_live()
  from public, anon, authenticated, service_role;
grant execute on function private.current_auth_session_is_live(), public.current_auth_session_is_live()
  to authenticated;

-- A confirmed identity still needs a password-authenticated session for application access.
create or replace function private.has_live_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.current_auth_session_is_live() and exists (
    select 1
    from jsonb_array_elements(case jsonb_typeof(auth.jwt() -> 'amr')
      when 'array' then auth.jwt() -> 'amr'
      else '[]'::jsonb
    end) as method(claim)
    where method.claim ->> 'method' = 'password'
      and jsonb_typeof(method.claim -> 'timestamp') = 'number'
  );
$$;
