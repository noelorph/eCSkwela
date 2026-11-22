alter table public.assessment_attempts
  add column resume_position integer check (resume_position >= 0);

-- Null starts at the first question. Zero is review; positive values are positions in the pinned version.
create function private.navigate_assessment_attempt(
  p_attempt_id uuid,
  p_destination_question_id uuid,
  p_question_id uuid,
  p_selected_option_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  attempt public.assessment_attempts := private.lock_student_attempt(p_attempt_id, actor);
  destination_position integer := 0;
begin
  if attempt.submitted_at is not null then
    raise exception 'Submitted attempts are immutable' using errcode = '55000';
  end if;
  if p_destination_question_id is not null then
    select q.position into destination_position from public.questions q
    where q.id = p_destination_question_id and q.assessment_version_id = attempt.assessment_version_id;
    if not found then
      raise exception 'Destination is outside this attempt' using errcode = '23514';
    end if;
  end if;
  if p_question_id is not null then
    perform private.save_attempt_answer(p_attempt_id, p_question_id, p_selected_option_id);
  elsif p_selected_option_id is not null then
    raise exception 'Select a question for this answer' using errcode = '23514';
  end if;

  update public.assessment_attempts set resume_position = destination_position, updated_at = now()
  where id = attempt.id;
  return attempt.id;
end;
$$;

create function public.navigate_assessment_attempt(
  p_attempt_id uuid,
  p_destination_question_id uuid default null,
  p_question_id uuid default null,
  p_selected_option_id uuid default null
) returns uuid language sql security invoker set search_path = '' as $$
  select private.navigate_assessment_attempt($1, $2, $3, $4);
$$;

revoke all on function private.navigate_assessment_attempt(uuid, uuid, uuid, uuid),
  public.navigate_assessment_attempt(uuid, uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.navigate_assessment_attempt(uuid, uuid, uuid, uuid),
  public.navigate_assessment_attempt(uuid, uuid, uuid, uuid) to authenticated;
