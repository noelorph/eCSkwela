create function private.professor_course_roster(p_course_id uuid)
returns table (
  enrollment_id uuid, full_name text, version_number integer, status text,
  confirmed_lessons integer, required_lessons integer,
  passed_assessments integer, required_assessments integer
)
language sql stable security definer set search_path = '' as $$
  select e.id, p.full_name, v.version_number,
    case
      when c.id is not null then 'completed'
      when l.confirmed > 0 or exists (
        select 1 from public.assessment_attempts t where t.enrollment_id = e.id
      ) then 'in_progress'
      else 'enrolled'
    end,
    l.confirmed, l.required, a.passed, a.required
  from public.enrollments e
  join public.profiles p on p.id = e.student_id
  join public.course_versions v on v.id = e.course_version_id
  left join public.course_completions c on c.enrollment_id = e.id
  cross join lateral (
    select count(progress.lesson_id)::integer as confirmed, count(*)::integer as required
    from public.lessons lesson
    left join public.lesson_progress progress on progress.lesson_id = lesson.id and progress.enrollment_id = e.id
    where lesson.course_version_id = e.course_version_id and lesson.required_for_completion
  ) l
  cross join lateral (
    select count(*) filter (where exists (
      select 1 from public.assessment_attempts attempt
      where attempt.enrollment_id = e.id and attempt.assessment_version_id = assessment.id and attempt.passed
    ))::integer as passed, count(*)::integer as required
    from public.assessment_versions assessment
    where assessment.course_version_id = e.course_version_id and assessment.required_for_completion
  ) a
  where e.course_id = p_course_id and private.owns_course(p_course_id);
$$;

create function public.professor_course_roster(p_course_id uuid)
returns table (
  enrollment_id uuid, full_name text, version_number integer, status text,
  confirmed_lessons integer, required_lessons integer,
  passed_assessments integer, required_assessments integer
)
language sql stable security invoker set search_path = '' as $$
  select * from private.professor_course_roster($1);
$$;

revoke all on function private.professor_course_roster(uuid), public.professor_course_roster(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.professor_course_roster(uuid), public.professor_course_roster(uuid)
  to authenticated;
