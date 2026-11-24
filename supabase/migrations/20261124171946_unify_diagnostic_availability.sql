alter table public.assessments
  add column diagnostic_start_enabled boolean not null default false
  check (not diagnostic_start_enabled or purpose = 'diagnostic');

-- Validate the latest publication without falling back to a superseded version.
create function private.current_diagnostic_version_id() returns uuid
language sql stable set search_path = '' as $$
  with latest as (
    select v.id, v.title, v.policy, v.draft_revision, v.reviewed_revision, v.reviewed_by, v.published_by
    from public.assessments a join public.assessment_versions v on v.assessment_id = a.id
    where a.purpose = 'diagnostic' and a.diagnostic_start_enabled and v.published_at is not null
    order by v.version_number desc
    limit 1
  )
  select v.id from latest v
  where v.reviewed_revision = v.draft_revision and v.reviewed_by = v.published_by
    and nullif(btrim(v.title), '') is not null
    and v.policy -> 'version' = '1'::jsonb and v.policy ->> 'feedback' in ('immediate', 'never')
    and not (v.policy ?| array['passing_percentage', 'attempt_limit'])
    and exists (select 1 from public.questions q where q.assessment_version_id = v.id)
    and not exists (
      select 1 from public.questions q where q.assessment_version_id = v.id and not exists (
        select 1 from public.question_topics m where m.question_id = q.id
      )
    );
$$;

-- A database operator activates the exact reviewed publication. For a cutover, use the
-- approved former environment assessment ID and its confirmed current version ID.
create function private.set_diagnostic_start_enabled(
  p_assessment_id uuid, p_enabled boolean, p_expected_version_id uuid default null
) returns void language plpgsql set search_path = '' as $$
begin
  update public.assessments set diagnostic_start_enabled = p_enabled
  where id = p_assessment_id and purpose = 'diagnostic';
  if not found then
    raise exception 'Expected the commissioned diagnostic assessment' using errcode = '22023';
  end if;
  if p_enabled and (p_expected_version_id is null
    or private.current_diagnostic_version_id() is distinct from p_expected_version_id)
  then
    raise exception 'Expected the current reviewed diagnostic version' using errcode = 'PT409';
  end if;
end;
$$;

create or replace function private.can_read_assessment_version(p_version_id uuid, p_study_only boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.assessment_versions v join public.assessments a on a.id = v.assessment_id
    where v.id = p_version_id and (
      (v.purpose = 'course' and (
        private.owns_course(v.course_id) or (v.published_at is not null
          and (private.can_read_course_version(v.course_version_id, true)
            or (not p_study_only and private.current_access_role() = 'student' and exists (
              select 1 from public.assessment_attempts t where t.assessment_version_id = v.id
                and t.student_id = auth.uid() and t.submitted_at is not null
            )))
        )
      ))
      or (v.purpose = 'diagnostic' and (
        (private.current_access_role() = 'professor' and a.author_id = auth.uid())
        or (private.current_access_role() = 'student' and v.published_at is not null and (
          v.id = private.current_diagnostic_version_id()
          or exists (
            select 1 from public.assessment_attempts t
            where t.assessment_version_id = v.id and t.student_id = auth.uid()
          )
        ))
      ))
    )
  );
$$;

create function private.student_diagnostic_overview()
returns table(id uuid, question_count integer, topics jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare current_version_id uuid;
begin
  perform private.require_phase_02_role('student');
  current_version_id := private.current_diagnostic_version_id();
  if current_version_id is null then return; end if;

  return query select current_version_id,
    (select count(*)::integer from public.questions q where q.assessment_version_id = current_version_id),
    (select jsonb_agg(to_jsonb(t) order by t.name, t.topic_id) from private.diagnostic_topics(current_version_id) t);
end;
$$;

create function public.student_diagnostic_overview()
returns table(id uuid, question_count integer, topics jsonb)
language sql stable security invoker set search_path = '' as $$
  select * from private.student_diagnostic_overview();
$$;

revoke all on function private.current_diagnostic_version_id(),
  private.set_diagnostic_start_enabled(uuid, boolean, uuid),
  private.student_diagnostic_overview(), public.student_diagnostic_overview()
  from public, anon, authenticated, service_role;
grant execute on function private.student_diagnostic_overview(), public.student_diagnostic_overview()
  to authenticated;

create or replace function private.start_assessment_attempt(p_version_id uuid, p_enrollment_id uuid default null)
returns public.assessment_attempts language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  version public.assessment_versions;
  enrollment public.enrollments;
  attempt public.assessment_attempts;
  current_diagnostic_id uuid;
  previous_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 5250202));
  select * into version from public.assessment_versions v
  where v.id = p_version_id and v.published_at is not null;
  if not found then raise exception 'Assessment is unavailable' using errcode = '42501'; end if;

  if version.purpose = 'course' then
    enrollment := private.check_study_enrollment(p_enrollment_id, actor);
    if enrollment.course_version_id <> version.course_version_id then
      raise exception 'Assessment is unavailable in this enrollment' using errcode = '42501';
    end if;
    select * into attempt from public.assessment_attempts t where t.student_id = actor
      and t.assessment_version_id = version.id and t.enrollment_id = enrollment.id and t.submitted_at is null;
    if found then return attempt; end if;
  else
    if p_enrollment_id is not null then
      raise exception 'Diagnostic attempts are independent from courses' using errcode = '22023';
    end if;
    select * into attempt from public.assessment_attempts t where t.student_id = actor
      and t.purpose = 'diagnostic' and t.submitted_at is null;
    if found then return attempt; end if;

    -- Publication and activation take an exclusive lock on the same assessment row.
    perform 1 from public.assessments where id = version.assessment_id for share;
    current_diagnostic_id := private.current_diagnostic_version_id();
    if current_diagnostic_id is null then
      raise exception 'The diagnostic is currently unavailable' using errcode = '55000';
    end if;
    if current_diagnostic_id <> version.id then
      raise exception 'Select the current diagnostic version' using errcode = 'PT409';
    end if;
  end if;

  select coalesce(max(t.attempt_number), 0) into previous_count
  from public.assessment_attempts t where t.student_id = actor and t.assessment_version_id = version.id;
  if previous_count >= (case when jsonb_typeof(version.policy -> 'attempt_limit') = 'number'
    then (version.policy ->> 'attempt_limit')::integer end)
  then raise exception 'The assessment attempt limit has been reached' using errcode = '55000'; end if;

  insert into public.assessment_attempts
    (student_id, assessment_version_id, purpose, enrollment_id, course_version_id, attempt_number)
  values (actor, version.id, version.purpose, enrollment.id, enrollment.course_version_id, previous_count + 1)
  returning * into attempt;
  return attempt;
end;
$$;
