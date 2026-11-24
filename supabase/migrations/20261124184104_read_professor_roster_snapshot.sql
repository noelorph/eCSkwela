create function public.professor_course_roster_snapshot(p_course_id uuid)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  -- Return one value so the API row limit cannot split the roster across reads.
  select coalesce(jsonb_agg(to_jsonb(roster) order by roster.full_name, roster.enrollment_id), '[]'::jsonb)
  from private.professor_course_roster($1) roster;
$$;

revoke all on function public.professor_course_roster_snapshot(uuid) from public, anon, authenticated, service_role;
grant execute on function public.professor_course_roster_snapshot(uuid) to authenticated;
