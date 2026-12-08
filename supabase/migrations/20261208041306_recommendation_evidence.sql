create function public.read_recommendation_evidence(p_student_id uuid, p_session_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with live_session as (
    select 1 from auth.sessions s
    join auth.users u on u.id = s.user_id
    where s.id = p_session_id and u.id = p_student_id and u.email_confirmed_at is not null
      and (s.not_after is null or s.not_after > statement_timestamp())
  ), approved_student as (
    select a.profile_id from private.account_access a
    where a.profile_id = p_student_id and a.role = 'student'
      and a.approval_status = 'approved' and a.account_status = 'active'
      and exists (select 1 from live_session)
  ), graded_attempts as (
    select a.id, a.purpose, a.assessment_version_id, a.course_version_id, a.submitted_at,
      a.correct_count, a.question_count, a.passed, v.assessment_id, v.course_id
    from approved_student s
    join public.assessment_attempts a on a.student_id = s.profile_id
    join public.assessment_versions v on v.id = a.assessment_version_id
    where a.submitted_at is not null and a.correct_count is not null and a.question_count is not null
  ), diagnostic as (
    select * from graded_attempts where purpose = 'diagnostic'
    order by submitted_at desc, id asc
    limit 1
  ), course_attempts as (
    select distinct on (assessment_id) * from graded_attempts where purpose = 'course'
    order by assessment_id, submitted_at desc, id asc
  ), selected_attempts as (
    select * from diagnostic
    union all
    select * from course_attempts
  ), assessment_entries as (
    select case when a.purpose = 'diagnostic' then 3 else 4 end as kind_order, a.id as source_id,
      jsonb_build_object(
        'kind', case when a.purpose = 'diagnostic' then 'diagnostic' else 'course_assessment' end,
        'recorded_at', a.submitted_at,
        'assessment_version_id', a.assessment_version_id,
        'correct_count', a.correct_count,
        'question_count', a.question_count,
        'topic_results', coalesce((
          select jsonb_agg(jsonb_build_object(
            'topic_id', t.topic_id, 'correct_count', t.correct_count, 'question_count', t.question_count
          ) order by t.topic_id)
          from public.attempt_topic_results t where t.attempt_id = a.id
        ), '[]'::jsonb)
      ) || case when a.purpose = 'course' then jsonb_build_object(
        'assessment_id', a.assessment_id,
        'course_id', a.course_id,
        'course_version_id', a.course_version_id,
        'passed', a.passed
      ) else '{}'::jsonb end as entry
    from selected_attempts a
  ), entries as (
    select 1 as kind_order, i.id as source_id, jsonb_build_object(
      'kind', 'interest', 'recorded_at', i.updated_at, 'text', i.text, 'topic_id', i.topic_id
    ) as entry
    from approved_student s join public.student_interests i on i.student_id = s.profile_id
    union all
    select 2, c.id, jsonb_build_object(
      'kind', 'claimed_skill', 'recorded_at', c.updated_at, 'text', c.text, 'topic_id', c.topic_id
    )
    from approved_student s join public.student_claimed_skills c on c.student_id = s.profile_id
    union all
    select kind_order, source_id, entry from assessment_entries
    union all
    select 5, c.id, jsonb_build_object(
      'kind', 'completion', 'recorded_at', c.completed_at,
      'course_id', c.course_id, 'course_version_id', c.course_version_id
    )
    from approved_student s join public.course_completions c on c.student_id = s.profile_id
  ), numbered_entries as (
    select entry, source_id, row_number() over (order by kind_order, source_id) as position
    from entries
  )
  select case
    when not exists (select 1 from live_session) then jsonb_build_object('status', 'session_expired')
    when not exists (select 1 from approved_student) then jsonb_build_object('status', 'access_denied')
    when not exists (select 1 from diagnostic) then jsonb_build_object('status', 'diagnostic_required')
    else jsonb_build_object(
      'status', 'ready',
      'snapshot', jsonb_build_object(
        'version', 1,
        'prepared_at', statement_timestamp(),
        'entries', (
          select jsonb_agg(entry || jsonb_build_object('ref', 'e' || position, 'source_id', source_id) order by position)
          from numbered_entries
        )
      )
    )
  end;
$$;

revoke all on function public.read_recommendation_evidence(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.read_recommendation_evidence(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
