alter table public.assessment_attempts
  add column answer_revision integer not null default 0 check (answer_revision >= 0);

drop function public.navigate_assessment_attempt(uuid, uuid, uuid, uuid);
drop function public.save_attempt_answer(uuid, uuid, uuid);
drop function public.finalize_assessment_attempt(uuid);
drop function private.navigate_assessment_attempt(uuid, uuid, uuid, uuid);
drop function private.save_attempt_answer(uuid, uuid, uuid);

-- Keep the existing grading transaction behind the revision check.
alter function private.finalize_assessment_attempt(uuid) rename to grade_assessment_attempt;
revoke all on function private.grade_assessment_attempt(uuid) from public, anon, authenticated, service_role;

create function private.lock_assessment_answers(p_attempt_id uuid, p_expected_answer_revision integer)
returns public.assessment_attempts language plpgsql set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  attempt public.assessment_attempts := private.lock_student_attempt(p_attempt_id, actor);
begin
  if attempt.answer_revision is distinct from p_expected_answer_revision then
    raise exception 'The saved answers have changed' using errcode = 'PT409';
  end if;
  return attempt;
end;
$$;

create function private.save_attempt_answer(
  p_attempt_id uuid, p_expected_answer_revision integer, p_question_id uuid, p_selected_option_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  attempt public.assessment_attempts := private.lock_assessment_answers(p_attempt_id, p_expected_answer_revision);
begin
  if attempt.submitted_at is not null then
    raise exception 'Submitted answers are immutable' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.questions q where q.id = p_question_id and q.assessment_version_id = attempt.assessment_version_id
  ) or (p_selected_option_id is not null and not exists (
    select 1 from public.question_options o where o.id = p_selected_option_id and o.question_id = p_question_id
  )) then raise exception 'Question or option is outside this attempt' using errcode = '23514'; end if;

  if p_selected_option_id is null then
    delete from public.attempt_answers where attempt_id = attempt.id and question_id = p_question_id;
  else
    insert into public.attempt_answers as saved (attempt_id, assessment_version_id, question_id, selected_option_id)
    values (attempt.id, attempt.assessment_version_id, p_question_id, p_selected_option_id)
    on conflict (attempt_id, question_id) do update set selected_option_id = excluded.selected_option_id,
      updated_at = now()
    where saved.selected_option_id is distinct from excluded.selected_option_id;
  end if;
  if found then
    update public.assessment_attempts set answer_revision = answer_revision + 1, updated_at = now()
    where id = attempt.id;
  end if;
  return attempt.id;
end;
$$;

create function private.navigate_assessment_attempt(
  p_attempt_id uuid, p_expected_answer_revision integer, p_destination_question_id uuid,
  p_question_id uuid, p_selected_option_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  attempt public.assessment_attempts := private.lock_assessment_answers(p_attempt_id, p_expected_answer_revision);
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
    perform private.save_attempt_answer(p_attempt_id, p_expected_answer_revision, p_question_id, p_selected_option_id);
  elsif p_selected_option_id is not null then
    raise exception 'Select a question for this answer' using errcode = '23514';
  end if;

  update public.assessment_attempts set resume_position = destination_position, updated_at = now()
  where id = attempt.id;
  return attempt.id;
end;
$$;

create function private.finalize_assessment_attempt(p_attempt_id uuid, p_expected_answer_revision integer)
returns public.assessment_attempts language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_assessment_answers(p_attempt_id, p_expected_answer_revision);
  return private.grade_assessment_attempt(p_attempt_id);
end;
$$;

create function public.save_attempt_answer(
  p_attempt_id uuid, p_expected_answer_revision integer, p_question_id uuid, p_selected_option_id uuid
) returns uuid language sql security invoker set search_path = '' as $$
  select private.save_attempt_answer($1, $2, $3, $4);
$$;

create function public.navigate_assessment_attempt(
  p_attempt_id uuid, p_expected_answer_revision integer, p_destination_question_id uuid default null,
  p_question_id uuid default null, p_selected_option_id uuid default null
) returns uuid language sql security invoker set search_path = '' as $$
  select private.navigate_assessment_attempt($1, $2, $3, $4, $5);
$$;

create function public.finalize_assessment_attempt(p_attempt_id uuid, p_expected_answer_revision integer)
returns public.assessment_attempts language sql security invoker set search_path = '' as $$
  select private.finalize_assessment_attempt($1, $2);
$$;

revoke all on function
  private.lock_assessment_answers(uuid, integer),
  private.save_attempt_answer(uuid, integer, uuid, uuid),
  public.save_attempt_answer(uuid, integer, uuid, uuid),
  private.navigate_assessment_attempt(uuid, integer, uuid, uuid, uuid),
  public.navigate_assessment_attempt(uuid, integer, uuid, uuid, uuid),
  private.finalize_assessment_attempt(uuid, integer),
  public.finalize_assessment_attempt(uuid, integer)
  from public, anon, authenticated, service_role;

grant execute on function
  private.save_attempt_answer(uuid, integer, uuid, uuid),
  public.save_attempt_answer(uuid, integer, uuid, uuid),
  private.navigate_assessment_attempt(uuid, integer, uuid, uuid, uuid),
  public.navigate_assessment_attempt(uuid, integer, uuid, uuid, uuid),
  private.finalize_assessment_attempt(uuid, integer),
  public.finalize_assessment_attempt(uuid, integer)
  to authenticated;
