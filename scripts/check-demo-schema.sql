with required_tables(schema_name, name) as (
  values ('public', 'profiles'), ('public', 'account_applications'),
    ('private', 'account_access'), ('private', 'audit_events')
), required_functions(schema_name, name, security_definer, authenticated_execute) as (
  values ('public', 'current_auth_session_is_live', false, true),
    ('private', 'current_auth_session_is_live', true, true),
    ('private', 'has_live_session', true, false),
    ('public', 'current_access_role', false, true),
    ('public', 'sign_in_access_state', false, true)
)
select tables.schema_name || '.' || tables.name as check_name,
  coalesce(relation.relkind = 'r' and relation.relrowsecurity, false) as passed
from required_tables as tables
left join pg_catalog.pg_namespace as ns on ns.nspname = tables.schema_name
left join pg_catalog.pg_class as relation on relation.relnamespace = ns.oid and relation.relname = tables.name
union all
select functions.schema_name || '.' || functions.name || '()', coalesce(
  routine.prosecdef = functions.security_definer
  and pg_catalog.has_function_privilege('authenticated', routine.oid, 'EXECUTE') = functions.authenticated_execute
  and not pg_catalog.has_function_privilege('anon', routine.oid, 'EXECUTE'), false)
from required_functions as functions
left join pg_catalog.pg_namespace as ns on ns.nspname = functions.schema_name
left join pg_catalog.pg_proc as routine
  on routine.pronamespace = ns.oid and routine.proname = functions.name and routine.pronargs = 0
union all
select 'auth.users provision_confirmed_user trigger', exists (
  select 1 from pg_catalog.pg_trigger as trigger
  join pg_catalog.pg_class as relation on relation.oid = trigger.tgrelid
  join pg_catalog.pg_namespace as table_schema on table_schema.oid = relation.relnamespace
  join pg_catalog.pg_proc as routine on routine.oid = trigger.tgfoid
  join pg_catalog.pg_namespace as function_schema on function_schema.oid = routine.pronamespace
  where table_schema.nspname = 'auth' and relation.relname = 'users'
    and trigger.tgname = 'provision_confirmed_user'
    and function_schema.nspname = 'private' and routine.proname = 'provision_confirmed_user'
    and trigger.tgenabled in ('O', 'A')
);
