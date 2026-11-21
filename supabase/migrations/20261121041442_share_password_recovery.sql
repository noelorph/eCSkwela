create table private.password_recoveries (
  handle_digest text primary key check (handle_digest ~ '^[0-9a-f]{64}$'),
  token_fingerprint text not null unique check (token_fingerprint ~ '^[0-9a-f]{64}$'),
  session_id uuid not null unique,
  form_id uuid not null,
  sealed_session text check (char_length(sealed_session) between 38 and 8192 and sealed_session ~ '^[A-Za-z0-9_-]+$'),
  expires_at timestamptz not null
);

create index password_recoveries_expires_at_idx on private.password_recoveries (expires_at);
alter table private.password_recoveries enable row level security;
revoke all on private.password_recoveries from public, anon, authenticated, service_role;

create function public.store_password_recovery(
  target_handle_digest text, target_token_fingerprint text, target_form_id uuid, target_sealed_session text
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  session_expiry timestamptz;
  stored_expiry timestamptz;
begin
  if target_sealed_session is null or not private.current_auth_session_is_live() or not exists (
    select 1
    from jsonb_array_elements(case jsonb_typeof(auth.jwt() -> 'amr')
      when 'array' then auth.jwt() -> 'amr'
      else '[]'::jsonb
    end) as method(claim)
    where method.claim ->> 'method' = 'otp'
  ) then
    return null;
  end if;

  session_expiry := least(clock_timestamp() + interval '10 minutes', to_timestamp((auth.jwt() ->> 'exp')::double precision));
  delete from private.password_recoveries where expires_at <= statement_timestamp();
  if session_expiry <= clock_timestamp() then
    return null;
  end if;

  insert into private.password_recoveries (handle_digest, token_fingerprint, session_id, form_id, sealed_session, expires_at)
  values (
    target_handle_digest, target_token_fingerprint, (auth.jwt() ->> 'session_id')::uuid,
    target_form_id, target_sealed_session, session_expiry
  )
  on conflict do nothing
  returning expires_at into stored_expiry;
  return stored_expiry;
end;
$$;

create function public.read_password_recovery(target_handle_digest text)
returns table (form_id uuid, sealed_session text, expires_at timestamptz)
language sql volatile security definer set search_path = '' as $$
  select recovery.form_id, recovery.sealed_session, recovery.expires_at
  from private.password_recoveries as recovery
  where recovery.handle_digest = target_handle_digest
    and recovery.sealed_session is not null
    and recovery.expires_at > clock_timestamp();
$$;

create function public.claim_password_recovery(target_handle_digest text, target_form_id uuid)
returns boolean
language sql volatile security definer set search_path = '' as $$
  -- Clear the ciphertext immediately and keep the fingerprint until expiry so a
  -- competing exchange cannot recreate a context for the same recovery link.
  with claimed as (
    update private.password_recoveries as recovery
    set sealed_session = null
    where recovery.handle_digest = target_handle_digest
      and recovery.form_id = target_form_id
      and recovery.session_id::text = auth.jwt() ->> 'session_id'
      and private.current_auth_session_is_live()
      and recovery.sealed_session is not null
      and recovery.expires_at > clock_timestamp()
    returning 1
  )
  select exists(select 1 from claimed);
$$;

revoke all on function public.store_password_recovery(text, text, uuid, text),
  public.read_password_recovery(text), public.claim_password_recovery(text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.store_password_recovery(text, text, uuid, text),
  public.claim_password_recovery(text, uuid) to authenticated;
grant execute on function public.read_password_recovery(text) to anon;
