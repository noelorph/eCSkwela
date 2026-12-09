create function public.list_path_conversations(p_student_id uuid, p_session_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.path_student_session(p_student_id, p_session_id) then
    jsonb_build_object('status', 'ready', 'value', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', path.id, 'title', left(first_turn.body, 120), 'updatedAt', path.updated_at
      ) order by path.updated_at desc, path.id)
      from private.learning_paths path
      cross join lateral (
        select turn.body from private.path_turns turn
        where turn.path_id = path.id and turn.role = 'student'
        order by turn.ordinal limit 1
      ) first_turn
      where path.student_id = p_student_id and path.deleted_at is null and path.archived_at is null
    ), '[]'::jsonb))
  else '{"status":"access_denied"}'::jsonb end;
$$;

revoke all on function public.list_path_conversations(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_path_conversations(uuid, uuid) to service_role;
notify pgrst, 'reload schema';
