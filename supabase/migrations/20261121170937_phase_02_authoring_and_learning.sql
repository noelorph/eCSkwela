create table public.specialisations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (btrim(slug) <> ''),
  name text not null check (btrim(name) <> '')
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (btrim(slug) <> ''),
  name text not null check (btrim(name) <> '')
);

insert into public.specialisations (slug, name) values
  ('software-engineering', 'Software Engineering'),
  ('artificial-intelligence', 'Artificial Intelligence'),
  ('machine-learning', 'Machine Learning'),
  ('mobile-development', 'Mobile Development'),
  ('ui-ux-design', 'UI/UX Design'),
  ('web-development', 'Web Development'),
  ('data-science', 'Data Science'),
  ('cloud-computing', 'Cloud Computing'),
  ('game-development', 'Game Development'),
  ('cybersecurity', 'Cybersecurity'),
  ('human-computer-interaction', 'Human-computer Interaction'),
  ('theory-of-computation', 'Theory of Computation');

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  professor_id uuid not null references public.profiles(id),
  current_published_version_id uuid,
  availability text not null default 'draft'
    check (availability in ('draft', 'published', 'archived', 'unpublished')),
  moderated_by uuid references public.profiles(id),
  moderation_reason text,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((availability = 'draft') = (current_published_version_id is null)),
  check ((moderated_by is null and moderation_reason is null and moderated_at is null)
    or (moderated_by is not null and btrim(moderation_reason) <> ''
      and moderation_reason is not null and moderated_at is not null)),
  check (availability not in ('archived', 'unpublished') or moderated_at is not null)
);

create table public.course_versions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  version_number integer not null check (version_number > 0),
  format text not null default 'text' check (format in ('text', 'video')),
  title text,
  summary text,
  draft_revision integer not null default 1 check (draft_revision > 0),
  completion_policy jsonb check (completion_policy is null or completion_policy =
    '{"version":1,"lesson_confirmation":"student"}'::jsonb),
  reviewed_revision integer,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  published_by uuid references public.profiles(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, version_number),
  unique (id, course_id),
  check ((reviewed_revision is null and reviewed_by is null and reviewed_at is null)
    or (reviewed_revision is not null and reviewed_revision = draft_revision
      and reviewed_by is not null and reviewed_at is not null)),
  check ((published_at is null and published_by is null)
    or (published_at is not null and published_by is not null and reviewed_at is not null))
);

alter table public.courses add constraint courses_current_version_fkey
  foreign key (current_published_version_id, id) references public.course_versions(id, course_id);
create unique index course_versions_one_draft_idx on public.course_versions(course_id)
  where published_at is null;
create index courses_professor_idx on public.courses(professor_id);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_version_id uuid not null references public.course_versions(id) on delete cascade,
  position integer not null check (position > 0),
  title text,
  body_markdown text,
  required_for_completion boolean,
  unique (course_version_id, position) deferrable initially deferred,
  unique (id, course_version_id)
);

create table public.course_specialisations (
  course_id uuid not null references public.courses(id),
  specialisation_id uuid not null references public.specialisations(id),
  primary key (course_id, specialisation_id)
);

create table public.draft_course_specialisations (
  course_version_id uuid not null references public.course_versions(id) on delete cascade,
  specialisation_id uuid not null references public.specialisations(id),
  primary key (course_version_id, specialisation_id)
);

create table public.course_version_topics (
  course_version_id uuid not null references public.course_versions(id) on delete cascade,
  topic_id uuid not null references public.topics(id),
  primary key (course_version_id, topic_id)
);

create table public.course_prerequisites (
  course_version_id uuid not null,
  course_id uuid not null,
  prerequisite_course_id uuid not null references public.courses(id),
  primary key (course_version_id, prerequisite_course_id),
  foreign key (course_version_id, course_id) references public.course_versions(id, course_id) on delete cascade,
  check (course_id <> prerequisite_course_id)
);

create index course_specialisations_specialisation_idx on public.course_specialisations(specialisation_id);
create index draft_course_specialisations_specialisation_idx on public.draft_course_specialisations(specialisation_id);
create index course_version_topics_topic_idx on public.course_version_topics(topic_id);
create index course_prerequisites_reverse_idx on public.course_prerequisites(prerequisite_course_id);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('course', 'diagnostic')),
  course_id uuid references public.courses(id),
  author_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (id, purpose),
  unique (id, course_id),
  check ((purpose = 'course') = (course_id is not null))
);

create unique index assessments_shared_diagnostic_idx on public.assessments(purpose)
  where purpose = 'diagnostic';
create index assessments_course_idx on public.assessments(course_id);

create table public.assessment_versions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null,
  purpose text not null,
  version_number integer not null check (version_number > 0),
  course_version_id uuid,
  course_id uuid,
  title text,
  required_for_completion boolean,
  policy jsonb check (policy is null or jsonb_typeof(policy) = 'object'),
  draft_revision integer not null default 1 check (draft_revision > 0),
  reviewed_revision integer,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  published_by uuid references public.profiles(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, version_number),
  unique (assessment_id, course_version_id),
  unique (id, purpose),
  unique (id, course_version_id),
  foreign key (assessment_id, purpose) references public.assessments(id, purpose),
  foreign key (assessment_id, course_id) references public.assessments(id, course_id),
  foreign key (course_version_id, course_id) references public.course_versions(id, course_id),
  check ((purpose = 'course' and course_version_id is not null and course_id is not null)
    or (purpose = 'diagnostic' and course_version_id is null and course_id is null
      and required_for_completion is null)),
  check ((reviewed_revision is null and reviewed_by is null and reviewed_at is null)
    or (reviewed_revision is not null and reviewed_revision = draft_revision
      and reviewed_by is not null and reviewed_at is not null)),
  check ((published_at is null and published_by is null)
    or (published_at is not null and published_by is not null and reviewed_at is not null))
);

create index assessment_versions_course_version_idx on public.assessment_versions(course_version_id);
create unique index assessment_versions_one_diagnostic_draft_idx
  on public.assessment_versions(assessment_id) where purpose = 'diagnostic' and published_at is null;

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  assessment_version_id uuid not null references public.assessment_versions(id) on delete cascade,
  position integer not null check (position > 0),
  type text check (type in ('multiple_choice', 'true_false')),
  prompt text,
  unique (assessment_version_id, position),
  unique (id, assessment_version_id)
);

create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  position integer not null check (position > 0),
  text text not null,
  unique (question_id, position),
  unique (id, question_id)
);

create table public.question_topics (
  question_id uuid not null references public.questions(id) on delete cascade,
  topic_id uuid not null references public.topics(id),
  primary key (question_id, topic_id)
);

create table public.question_lesson_refs (
  question_id uuid not null,
  lesson_id uuid not null,
  assessment_version_id uuid not null,
  course_version_id uuid not null,
  primary key (question_id, lesson_id),
  foreign key (question_id, assessment_version_id)
    references public.questions(id, assessment_version_id) on delete cascade,
  foreign key (assessment_version_id, course_version_id)
    references public.assessment_versions(id, course_version_id) on delete cascade,
  foreign key (lesson_id, course_version_id) references public.lessons(id, course_version_id)
);

create table private.answer_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_option_id uuid,
  explanation text,
  foreign key (correct_option_id, question_id) references public.question_options(id, question_id)
    on delete cascade
);

create index question_topics_topic_idx on public.question_topics(topic_id);
create index question_lesson_refs_lesson_idx on public.question_lesson_refs(lesson_id);

create table public.course_bookmarks (
  student_id uuid not null references public.profiles(id),
  course_id uuid not null references public.courses(id),
  created_at timestamptz not null default now(),
  primary key (student_id, course_id)
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id),
  course_id uuid not null references public.courses(id),
  course_version_id uuid not null,
  enrolled_at timestamptz not null default now(),
  unique (student_id, course_id),
  unique (id, course_version_id),
  unique (id, student_id, course_version_id),
  unique (id, student_id, course_id, course_version_id),
  foreign key (course_version_id, course_id) references public.course_versions(id, course_id)
);

create table public.lesson_progress (
  enrollment_id uuid not null,
  lesson_id uuid not null,
  course_version_id uuid not null,
  confirmed_at timestamptz not null default now(),
  primary key (enrollment_id, lesson_id),
  foreign key (enrollment_id, course_version_id) references public.enrollments(id, course_version_id),
  foreign key (lesson_id, course_version_id) references public.lessons(id, course_version_id)
);

create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id),
  assessment_version_id uuid not null,
  purpose text not null,
  enrollment_id uuid,
  course_version_id uuid,
  attempt_number integer not null check (attempt_number > 0),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  correct_count integer,
  question_count integer,
  passed boolean,
  unique (student_id, assessment_version_id, attempt_number),
  unique (id, assessment_version_id),
  unique (id, assessment_version_id, enrollment_id, passed),
  foreign key (assessment_version_id, purpose) references public.assessment_versions(id, purpose),
  foreign key (assessment_version_id, course_version_id)
    references public.assessment_versions(id, course_version_id),
  foreign key (enrollment_id, student_id, course_version_id)
    references public.enrollments(id, student_id, course_version_id),
  check ((purpose = 'course' and enrollment_id is not null and course_version_id is not null)
    or (purpose = 'diagnostic' and enrollment_id is null and course_version_id is null and passed is null)),
  check ((submitted_at is null and correct_count is null and question_count is null and passed is null)
    or (submitted_at is not null and correct_count is not null and question_count is not null
      and question_count > 0 and correct_count between 0 and question_count
      and (purpose = 'diagnostic' or passed is not null)))
);

create unique index assessment_attempts_one_open_idx
  on public.assessment_attempts(student_id, assessment_version_id) where submitted_at is null;
create unique index assessment_attempts_one_open_diagnostic_idx
  on public.assessment_attempts(student_id) where purpose = 'diagnostic' and submitted_at is null;
create index assessment_attempts_version_idx on public.assessment_attempts(assessment_version_id);
create index assessment_attempts_enrollment_idx on public.assessment_attempts(enrollment_id);
create index course_bookmarks_course_idx on public.course_bookmarks(course_id);
create index enrollments_course_idx on public.enrollments(course_id);
create index enrollments_course_version_idx on public.enrollments(course_version_id);
create index lesson_progress_lesson_idx on public.lesson_progress(lesson_id);

create table public.attempt_answers (
  attempt_id uuid not null,
  assessment_version_id uuid not null,
  question_id uuid not null,
  selected_option_id uuid not null,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id),
  foreign key (attempt_id, assessment_version_id) references public.assessment_attempts(id, assessment_version_id),
  foreign key (question_id, assessment_version_id) references public.questions(id, assessment_version_id),
  foreign key (selected_option_id, question_id) references public.question_options(id, question_id)
);

create table public.attempt_topic_results (
  attempt_id uuid not null references public.assessment_attempts(id),
  topic_id uuid not null references public.topics(id),
  correct_count integer not null,
  question_count integer not null check (question_count > 0),
  primary key (attempt_id, topic_id),
  check (correct_count between 0 and question_count)
);

create table public.course_completions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null,
  course_id uuid not null,
  course_version_id uuid not null,
  enrollment_id uuid not null unique,
  completed_at timestamptz not null default now(),
  unique (student_id, course_id),
  unique (id, enrollment_id, course_version_id),
  foreign key (enrollment_id, student_id, course_id, course_version_id)
    references public.enrollments(id, student_id, course_id, course_version_id)
);

create table public.completion_assessment_evidence (
  completion_id uuid not null,
  assessment_version_id uuid not null,
  attempt_id uuid not null,
  enrollment_id uuid not null,
  course_version_id uuid not null,
  passed boolean generated always as (true) stored,
  primary key (completion_id, assessment_version_id),
  foreign key (completion_id, enrollment_id, course_version_id)
    references public.course_completions(id, enrollment_id, course_version_id),
  foreign key (assessment_version_id, course_version_id)
    references public.assessment_versions(id, course_version_id),
  foreign key (attempt_id, assessment_version_id, enrollment_id, passed)
    references public.assessment_attempts(id, assessment_version_id, enrollment_id, passed)
);

-- Grants expose only read models. Transaction routines below own all application writes.
do $$
declare relation regclass;
begin
  foreach relation in array array[
    'public.specialisations', 'public.topics', 'public.courses', 'public.course_versions',
    'public.lessons', 'public.course_specialisations', 'public.draft_course_specialisations',
    'public.course_version_topics',
    'public.course_prerequisites', 'public.assessments', 'public.assessment_versions',
    'public.questions', 'public.question_options', 'public.question_topics', 'public.question_lesson_refs',
    'public.course_bookmarks', 'public.enrollments', 'public.lesson_progress', 'public.assessment_attempts',
    'public.attempt_answers', 'public.attempt_topic_results', 'public.course_completions',
    'public.completion_assessment_evidence', 'private.answer_keys'
  ]::regclass[] loop
    execute format('alter table %s enable row level security', relation);
    execute format('revoke all on table %s from public, anon, authenticated, service_role', relation);
    if relation <> 'private.answer_keys'::regclass then
      execute format('grant select on table %s to authenticated', relation);
    end if;
  end loop;
end;
$$;

-- Keep moderation metadata out of ordinary catalogue and roster queries.
revoke select on public.courses from authenticated;
grant select (id, professor_id, current_published_version_id, availability, created_at, updated_at)
  on public.courses to authenticated;

create function private.owns_course(p_course_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.current_access_role() = 'professor' and exists (
    select 1 from public.courses c where c.id = p_course_id and c.professor_id = auth.uid()
  );
$$;

create function private.can_read_course_version(p_version_id uuid, p_study_only boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.course_versions v join public.courses c on c.id = v.course_id
    where v.id = p_version_id and (
      (private.current_access_role() = 'professor' and c.professor_id = auth.uid())
      or (private.current_access_role() = 'student' and v.published_at is not null and (
        (not p_study_only and c.availability = 'published' and c.current_published_version_id = v.id)
        or ((not p_study_only or c.availability in ('published', 'archived')) and exists (
          select 1 from public.enrollments e where e.student_id = auth.uid() and e.course_version_id = v.id
        ))
      ))
    )
  );
$$;

create function private.can_read_assessment_version(p_version_id uuid, p_study_only boolean) returns boolean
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
          not exists (
            select 1 from public.assessment_versions newer
            where newer.assessment_id = a.id and newer.published_at is not null
              and newer.version_number > v.version_number
          )
          or exists (
            select 1 from public.assessment_attempts t
            where t.assessment_version_id = v.id and t.student_id = auth.uid()
          )
        ))
      ))
    )
  );
$$;

revoke all on function private.owns_course(uuid), private.can_read_course_version(uuid, boolean),
  private.can_read_assessment_version(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function private.owns_course(uuid), private.can_read_course_version(uuid, boolean),
  private.can_read_assessment_version(uuid, boolean) to authenticated;

create policy specialisations_read on public.specialisations for select to authenticated
  using ((select private.current_access_role()) in ('student', 'professor'));
create policy topics_read on public.topics for select to authenticated
  using ((select private.current_access_role()) in ('student', 'professor'));
create policy courses_read on public.courses for select to authenticated using (
  ((select private.current_access_role()) = 'professor' and professor_id = (select auth.uid()))
  or ((select private.current_access_role()) = 'student' and (
    availability = 'published' or exists (
      select 1 from public.enrollments e where e.course_id = courses.id and e.student_id = (select auth.uid())
    )
  ))
);
create policy course_versions_read on public.course_versions for select to authenticated
  using (private.can_read_course_version(id, false));
create policy lessons_read on public.lessons for select to authenticated
  using (private.can_read_course_version(course_version_id, true));
create policy course_specialisations_read on public.course_specialisations for select to authenticated
  using (exists (select 1 from public.courses c where c.id = course_specialisations.course_id));
create policy draft_course_specialisations_read on public.draft_course_specialisations for select to authenticated
  using ((select private.current_access_role()) = 'professor'
    and private.can_read_course_version(course_version_id, false));
create policy course_version_topics_read on public.course_version_topics for select to authenticated
  using (private.can_read_course_version(course_version_id, false));
create policy course_prerequisites_read on public.course_prerequisites for select to authenticated
  using (private.can_read_course_version(course_version_id, false));
create policy assessments_read on public.assessments for select to authenticated using (
  exists (select 1 from public.assessment_versions v where v.assessment_id = assessments.id)
);
create policy assessment_versions_read on public.assessment_versions for select to authenticated
  using (private.can_read_assessment_version(id, false));
create policy questions_read on public.questions for select to authenticated
  using (private.can_read_assessment_version(assessment_version_id, true));
create policy question_options_read on public.question_options for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_options.question_id));
create policy question_topics_read on public.question_topics for select to authenticated
  using ((select private.current_access_role()) = 'professor'
    and exists (select 1 from public.questions q where q.id = question_topics.question_id));
create policy question_lesson_refs_read on public.question_lesson_refs for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_lesson_refs.question_id));
create policy course_bookmarks_read on public.course_bookmarks for select to authenticated
  using ((select private.current_access_role()) = 'student' and student_id = (select auth.uid()));
create policy enrollments_read on public.enrollments for select to authenticated using (
  ((select private.current_access_role()) = 'student' and student_id = (select auth.uid()))
  or private.owns_course(course_id)
);
create policy lesson_progress_read on public.lesson_progress for select to authenticated
  using (exists (select 1 from public.enrollments e where e.id = lesson_progress.enrollment_id));
create policy assessment_attempts_read on public.assessment_attempts for select to authenticated
  using ((select private.current_access_role()) = 'student' and student_id = (select auth.uid())
    and (submitted_at is not null or private.can_read_assessment_version(assessment_version_id, true)));
create policy attempt_answers_read on public.attempt_answers for select to authenticated
  using (exists (select 1 from public.assessment_attempts a where a.id = attempt_answers.attempt_id));
create policy course_completions_read on public.course_completions for select to authenticated using (
  ((select private.current_access_role()) = 'student' and student_id = (select auth.uid()))
  or private.owns_course(course_id)
);
create policy completion_assessment_evidence_read on public.completion_assessment_evidence for select to authenticated
  using ((select private.current_access_role()) = 'student' and exists (
    select 1 from public.course_completions c where c.id = completion_assessment_evidence.completion_id
  ));

create view public.completion_badges with (security_invoker = true) as
  select c.id as completion_id, c.student_id, c.course_id, c.course_version_id, v.title, c.completed_at
  from public.course_completions c join public.course_versions v on v.id = c.course_version_id;
revoke all on public.completion_badges from public, anon, authenticated, service_role;
grant select on public.completion_badges to authenticated;

create function private.require_phase_02_role(p_role text) returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null or private.current_access_role() is distinct from p_role then
    raise exception 'Current % access is required', p_role using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- All draft writes and publication take locks in course -> course-version -> assessment order.
create function private.lock_course_draft(p_version_id uuid) returns public.course_versions
language plpgsql set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  draft public.course_versions;
begin
  perform 1 from public.courses c
  where c.professor_id = actor and c.id = (
    select v.course_id from public.course_versions v where v.id = p_version_id
  )
  for update;
  if not found then
    raise exception 'Course draft is unavailable' using errcode = '42501';
  end if;
  select * into draft from public.course_versions where id = p_version_id for update;
  if not found then
    raise exception 'Course draft is unavailable' using errcode = '42501';
  end if;
  return draft;
end;
$$;

create function private.check_draft_revision(p_current integer, p_expected integer, p_published timestamptz)
returns void language plpgsql set search_path = '' as $$
begin
  if p_published is not null then
    raise exception 'The published version is immutable' using errcode = '55000';
  end if;
  if p_current is distinct from p_expected then
    raise exception 'The draft revision has changed' using errcode = '40001';
  end if;
end;
$$;

create function private.create_course_draft(p_title text) returns public.course_versions
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  course_id uuid;
  draft public.course_versions;
begin
  insert into public.courses (professor_id) values (actor) returning id into course_id;
  insert into public.course_versions (course_id, version_number, title) values (course_id, 1, p_title)
    returning * into draft;
  return draft;
end;
$$;

create function private.validate_course_prerequisites(p_course_id uuid, p_version_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (
    with recursive reachable(course_id) as (
      select p.prerequisite_course_id from public.course_prerequisites p where p.course_version_id = p_version_id
      union
      select p.prerequisite_course_id
      from reachable r
      join public.courses c on c.id = r.course_id and c.availability in ('published', 'archived')
      join public.course_versions v on v.course_id = c.id and v.published_at is not null
      join public.course_prerequisites p on p.course_version_id = v.id
    )
    select 1 from reachable where course_id = p_course_id
  ) then
    raise exception 'Course prerequisites contain a cycle' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.course_prerequisites p
    join public.courses c on c.id = p.prerequisite_course_id
    where p.course_version_id = p_version_id and c.availability <> 'published'
  ) then
    raise exception 'Course prerequisites must reference available published courses' using errcode = '23514';
  end if;
end;
$$;

create function private.save_course_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions;
  submitted_lesson record;
  changed_lessons uuid[] := '{}';
  keep_lessons uuid[] := '{}';
begin
  -- Serialize graph changes with publications so mutually dependent releases cannot race.
  perform private.require_phase_02_role('professor');
  perform pg_advisory_xact_lock(5250201);
  draft := private.lock_course_draft(p_version_id);
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise exception 'Expected course draft fields' using errcode = '22023';
  end if;

  if p_changes ? 'lessons' then
    for submitted_lesson in
      select * from jsonb_to_recordset(p_changes -> 'lessons')
        as l(id uuid, position integer, title text, body_markdown text, required_for_completion boolean)
    loop
      if submitted_lesson.id is null or submitted_lesson.id = any(keep_lessons) then
        raise exception 'Expected unique lesson identifiers' using errcode = '22023';
      end if;
      keep_lessons := array_append(keep_lessons, submitted_lesson.id);
      if exists (
        select 1 from public.lessons l where l.id = submitted_lesson.id and l.course_version_id <> draft.id
      ) then
        raise exception 'Lesson belongs to another version' using errcode = '23514';
      end if;
      insert into public.lessons as l (id, course_version_id, position, title, body_markdown, required_for_completion)
      values (submitted_lesson.id, draft.id, submitted_lesson.position, submitted_lesson.title,
        submitted_lesson.body_markdown, submitted_lesson.required_for_completion)
      on conflict (id) do update
        set position = excluded.position, title = excluded.title, body_markdown = excluded.body_markdown,
          required_for_completion = excluded.required_for_completion
      where l.course_version_id = draft.id and (l.position, l.title, l.body_markdown, l.required_for_completion)
        is distinct from (excluded.position, excluded.title, excluded.body_markdown, excluded.required_for_completion);
      if found then
        changed_lessons := array_append(changed_lessons, submitted_lesson.id);
      elsif not exists (
        select 1 from public.lessons l where l.id = submitted_lesson.id and l.course_version_id = draft.id
      ) then
        raise exception 'Lesson belongs to another version' using errcode = '23514';
      end if;
    end loop;
    if exists (
      select 1 from public.question_lesson_refs r
      where r.course_version_id = draft.id and not (r.lesson_id = any(keep_lessons))
    ) then
      raise exception 'Update assessment lesson references before deleting lessons' using errcode = '23503';
    end if;
    delete from public.lessons l where l.course_version_id = draft.id and not (l.id = any(keep_lessons));

    update public.assessment_versions v set draft_revision = v.draft_revision + 1,
      reviewed_revision = null, reviewed_by = null, reviewed_at = null, updated_at = now()
    where v.course_version_id = draft.id and exists (
      select 1 from public.question_lesson_refs r
      where r.assessment_version_id = v.id and r.lesson_id = any(changed_lessons)
    );
  end if;

  if p_changes ? 'topic_ids' then
    delete from public.course_version_topics where course_version_id = draft.id;
    insert into public.course_version_topics (course_version_id, topic_id)
    select draft.id, id::uuid from jsonb_array_elements_text(p_changes -> 'topic_ids') as j(id);
  end if;
  if p_changes ? 'specialisation_ids' then
    delete from public.draft_course_specialisations where course_version_id = draft.id;
    insert into public.draft_course_specialisations (course_version_id, specialisation_id)
    select draft.id, id::uuid from jsonb_array_elements_text(p_changes -> 'specialisation_ids') as j(id);
  end if;
  if p_changes ? 'prerequisite_course_ids' then
    delete from public.course_prerequisites where course_version_id = draft.id;
    insert into public.course_prerequisites (course_version_id, course_id, prerequisite_course_id)
    select draft.id, draft.course_id, id::uuid from jsonb_array_elements_text(p_changes -> 'prerequisite_course_ids') as j(id);
    perform private.validate_course_prerequisites(draft.course_id, draft.id);
  end if;

  update public.course_versions v
  set title = case when p_changes ? 'title' then p_changes ->> 'title' else v.title end,
    summary = case when p_changes ? 'summary' then p_changes ->> 'summary' else v.summary end,
    completion_policy = case when p_changes ? 'completion_policy'
      then nullif(p_changes -> 'completion_policy', 'null'::jsonb) else v.completion_policy end,
    draft_revision = v.draft_revision + 1, reviewed_revision = null, reviewed_by = null,
    reviewed_at = null, updated_at = now()
  where v.id = draft.id returning * into draft;
  return draft;
end;
$$;

create function private.delete_course_draft(p_version_id uuid, p_expected_revision integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare draft public.course_versions := private.lock_course_draft(p_version_id);
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  delete from public.assessment_versions where course_version_id = draft.id;
  delete from public.course_versions where id = draft.id;
  -- A stable assessment identity remains if it has any earlier versions.
  delete from public.assessments a where a.course_id = draft.course_id
    and not exists (select 1 from public.assessment_versions v where v.assessment_id = a.id);
  delete from public.courses where id = draft.course_id and availability = 'draft';
  return draft.id;
end;
$$;

create function private.review_course_draft(p_version_id uuid, p_expected_revision integer)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare draft public.course_versions := private.lock_course_draft(p_version_id);
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if nullif(btrim(draft.title), '') is null or nullif(btrim(draft.summary), '') is null
    or not exists (select 1 from public.lessons where course_version_id = draft.id)
    or exists (
      select 1 from public.lessons where course_version_id = draft.id
        and (nullif(btrim(title), '') is null or nullif(btrim(body_markdown), '') is null)
    )
  then
    raise exception 'Complete the course title, summary and lessons before review' using errcode = '23514';
  end if;

  update public.course_versions set reviewed_revision = draft_revision, reviewed_by = auth.uid(),
    reviewed_at = now(), updated_at = now() where id = draft.id returning * into draft;
  return draft;
end;
$$;

create function private.lock_assessment_draft(p_version_id uuid) returns public.assessment_versions
language plpgsql set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  parent_version_id uuid;
  draft public.assessment_versions;
begin
  select v.course_version_id into parent_version_id
  from public.assessment_versions v join public.assessments a on a.id = v.assessment_id
  where v.id = p_version_id and a.author_id = actor;
  if not found then
    raise exception 'Assessment draft is unavailable' using errcode = '42501';
  end if;
  if parent_version_id is null then
    -- Lock the shared diagnostic identity before its version.
    perform 1 from public.assessments a join public.assessment_versions v on v.assessment_id = a.id
    where v.id = p_version_id and a.author_id = actor for update of a;
  else
    perform private.lock_course_draft(parent_version_id);
  end if;

  select * into draft from public.assessment_versions where id = p_version_id for update;
  if not found then
    raise exception 'Assessment draft is unavailable' using errcode = '42501';
  end if;
  return draft;
end;
$$;

create function private.create_assessment_draft(p_course_version_id uuid, p_expected_revision integer)
returns public.assessment_versions language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  course_draft public.course_versions;
  new_assessment uuid;
  draft public.assessment_versions;
begin
  course_draft := private.lock_course_draft(p_course_version_id);
  perform private.check_draft_revision(course_draft.draft_revision, p_expected_revision, course_draft.published_at);
  insert into public.assessments (purpose, course_id, author_id) values ('course', course_draft.course_id, actor)
    returning id into new_assessment;
  insert into public.assessment_versions
    (assessment_id, purpose, version_number, course_version_id, course_id)
  values (new_assessment, 'course', 1, course_draft.id, course_draft.course_id) returning * into draft;
  return draft;
end;
$$;

-- Commissioning assigns the shared diagnostic identity to its professor outside the Data API.
create function private.create_diagnostic_draft() returns public.assessment_versions
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  diagnostic_id uuid;
  draft public.assessment_versions;
begin
  select id into diagnostic_id from public.assessments
  where purpose = 'diagnostic' and author_id = actor for update;
  if not found then
    raise exception 'Shared diagnostic authorisation is required' using errcode = '42501';
  end if;
  select * into draft from public.assessment_versions
  where assessment_id = diagnostic_id and published_at is null;
  if found then return draft; end if;

  insert into public.assessment_versions (assessment_id, purpose, version_number)
  select diagnostic_id, 'diagnostic', coalesce(max(version_number), 0) + 1
  from public.assessment_versions where assessment_id = diagnostic_id
  returning * into draft;
  return draft;
end;
$$;

create function private.save_assessment_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.assessment_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.assessment_versions := private.lock_assessment_draft(p_version_id);
  question record;
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise exception 'Expected assessment draft fields' using errcode = '22023';
  end if;

  if p_changes ? 'questions' then
    delete from public.questions where assessment_version_id = draft.id;
    for question in
      select * from jsonb_to_recordset(p_changes -> 'questions') as q(
        id uuid, position integer, type text, prompt text, options jsonb, correct_option_id uuid,
        explanation text, topic_ids uuid[], lesson_ids uuid[]
      )
    loop
      insert into public.questions (id, assessment_version_id, position, type, prompt)
      values (question.id, draft.id, question.position, question.type, question.prompt);
      insert into public.question_options (id, question_id, position, text)
      select o.id, question.id, o.position, o.text
      from jsonb_to_recordset(question.options) as o(id uuid, position integer, text text);
      if question.correct_option_id is not null or question.explanation is not null then
        insert into private.answer_keys (question_id, correct_option_id, explanation)
        values (question.id, question.correct_option_id, question.explanation);
      end if;
      insert into public.question_topics (question_id, topic_id)
      select question.id, id from unnest(question.topic_ids) as mapping(id);
      insert into public.question_lesson_refs (question_id, lesson_id, assessment_version_id, course_version_id)
      select question.id, id, draft.id, draft.course_version_id from unnest(question.lesson_ids) as mapping(id);
    end loop;
  end if;

  update public.assessment_versions v
  set title = case when p_changes ? 'title' then p_changes ->> 'title' else v.title end,
    required_for_completion = case when p_changes ? 'required_for_completion'
      then (p_changes ->> 'required_for_completion')::boolean else v.required_for_completion end,
    policy = case when p_changes -> 'policy' = 'null'::jsonb then null
      when p_changes ? 'policy' then jsonb_strip_nulls(jsonb_build_object(
        'version', p_changes -> 'policy' -> 'version',
        'passing_percentage', p_changes -> 'policy' -> 'passing_percentage',
        'attempt_limit', p_changes -> 'policy' -> 'attempt_limit',
        'feedback', p_changes -> 'policy' -> 'feedback'
      ))
      else v.policy end,
    draft_revision = v.draft_revision + 1, reviewed_revision = null, reviewed_by = null, reviewed_at = null,
    updated_at = now()
  where v.id = draft.id returning * into draft;
  return draft;
end;
$$;

create function private.review_assessment_draft(p_version_id uuid, p_expected_revision integer)
returns public.assessment_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.assessment_versions := private.lock_assessment_draft(p_version_id);
  policy jsonb := draft.policy;
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);

  if nullif(btrim(draft.title), '') is null
    or not exists (select 1 from public.questions q where q.assessment_version_id = draft.id)
    or exists (
      select 1 from public.questions q
      where q.assessment_version_id = draft.id and (
        q.type is null or nullif(btrim(q.prompt), '') is null
        or not exists (select 1 from private.answer_keys k where k.question_id = q.id and k.correct_option_id is not null)
        or exists (select 1 from public.question_options o where o.question_id = q.id and btrim(o.text) = '')
        or (q.type = 'multiple_choice' and (
          select count(*) from public.question_options o where o.question_id = q.id
        ) < 2)
        or (q.type = 'true_false' and (
          select array_agg(lower(btrim(o.text)) order by lower(btrim(o.text)))
          from public.question_options o where o.question_id = q.id
        ) is distinct from array['false', 'true'])
        or (draft.purpose = 'diagnostic' and not exists (
          select 1 from public.question_topics t where t.question_id = q.id
        ))
      )
    )
  then
    raise exception 'Complete the questions, options, answer keys and applicable mappings before review'
      using errcode = '23514';
  end if;

  if policy is null or (policy -> 'version') is distinct from '1'::jsonb
    or coalesce(policy ->> 'feedback', '') not in ('immediate', 'after_attempt_limit', 'never')
  then
    raise exception 'Supply an explicit assessment feedback policy' using errcode = '23514';
  end if;
  if draft.purpose = 'course' then
    if draft.required_for_completion is null or jsonb_typeof(policy -> 'passing_percentage') is distinct from 'number'
      or not (policy ? 'attempt_limit')
    then
      raise exception 'Supply passing, attempt and required-status policies' using errcode = '23514';
    end if;
    if (policy ->> 'passing_percentage')::numeric not between 0 and 100
      or not (
        (policy -> 'attempt_limit' = '"unlimited"'::jsonb and policy ->> 'feedback' <> 'after_attempt_limit')
        or (jsonb_typeof(policy -> 'attempt_limit') = 'number'
          and policy ->> 'attempt_limit' ~ '^[1-9][0-9]{0,9}$'
          and (policy ->> 'attempt_limit')::numeric <= 2147483647)
      )
    then
      raise exception 'Invalid passing, attempt or feedback policy' using errcode = '23514';
    end if;
  elsif policy ?| array['passing_percentage', 'attempt_limit'] or policy ->> 'feedback' = 'after_attempt_limit' then
    raise exception 'Diagnostic retakes do not use course passing or attempt policies' using errcode = '23514';
  end if;

  update public.assessment_versions set reviewed_revision = draft_revision, reviewed_by = auth.uid(),
    reviewed_at = now(), updated_at = now() where id = draft.id returning * into draft;
  return draft;
end;
$$;

create function private.assessment_author_keys(p_version_id uuid)
returns table(question_id uuid, correct_option_id uuid, explanation text)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := private.require_phase_02_role('professor');
begin
  if not exists (
    select 1 from public.assessment_versions v join public.assessments a on a.id = v.assessment_id
    left join public.courses c on c.id = v.course_id
    where v.id = p_version_id and a.author_id = actor and (v.purpose = 'diagnostic' or c.professor_id = actor)
  ) then
    raise exception 'Assessment is unavailable' using errcode = '42501';
  end if;
  return query select k.question_id, k.correct_option_id, k.explanation
  from private.answer_keys k join public.questions q on q.id = k.question_id
  where q.assessment_version_id = p_version_id;
end;
$$;

create function private.publish_course(
  p_version_id uuid, p_expected_revision integer, p_expected_assessment_revisions jsonb
)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  draft public.course_versions;
begin
  perform pg_advisory_xact_lock(5250201);
  draft := private.lock_course_draft(p_version_id);
  if p_expected_assessment_revisions is distinct from (
    select coalesce(jsonb_object_agg(v.id, v.draft_revision), '{}'::jsonb)
    from public.assessment_versions v where v.course_version_id = draft.id
  ) then
    raise exception 'The assessment drafts have changed' using errcode = '40001';
  end if;
  if draft.published_at is not null and draft.draft_revision = p_expected_revision then
    return draft;
  end if;
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);

  if (select availability from public.courses where id = draft.course_id) in ('archived', 'unpublished') then
    raise exception 'A moderated course cannot be relisted by publication' using errcode = '55000';
  end if;
  if draft.reviewed_revision is distinct from draft.draft_revision or draft.reviewed_by is distinct from actor then
    raise exception 'Confirm the current course review before publishing' using errcode = '23514';
  end if;
  if draft.completion_policy is null or exists (
    select 1 from public.lessons where course_version_id = draft.id and required_for_completion is null
  ) then
    raise exception 'Confirm completion policy and lesson requirements before publishing' using errcode = '23514';
  end if;
  if not exists (select 1 from public.assessment_versions v where v.course_version_id = draft.id)
    or exists (
      select 1 from public.assessment_versions v where v.course_version_id = draft.id
        and (v.reviewed_revision is distinct from v.draft_revision or v.reviewed_by is distinct from actor)
    )
  then
    raise exception 'Confirm review and policy for every assessment before publishing' using errcode = '23514';
  end if;
  perform private.validate_course_prerequisites(draft.course_id, draft.id);

  update public.assessment_versions set published_by = actor, published_at = now(), updated_at = now()
  where course_version_id = draft.id;
  update public.course_versions set published_by = actor, published_at = now(), updated_at = now()
  where id = draft.id returning * into draft;
  delete from public.course_specialisations where course_id = draft.course_id;
  insert into public.course_specialisations (course_id, specialisation_id)
  select draft.course_id, mapping.specialisation_id from public.draft_course_specialisations mapping
  where mapping.course_version_id = draft.id;
  delete from public.draft_course_specialisations where course_version_id = draft.id;
  update public.courses set current_published_version_id = draft.id, availability = 'published', updated_at = now()
  where id = draft.course_id;
  return draft;
end;
$$;

create function private.publish_diagnostic(p_version_id uuid, p_expected_revision integer)
returns public.assessment_versions language plpgsql security definer set search_path = '' as $$
declare draft public.assessment_versions := private.lock_assessment_draft(p_version_id);
begin
  if draft.purpose <> 'diagnostic' then
    raise exception 'Expected a shared diagnostic version' using errcode = '23514';
  end if;
  if draft.published_at is not null and draft.draft_revision = p_expected_revision then return draft; end if;
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if draft.reviewed_revision is distinct from draft.draft_revision or draft.reviewed_by is distinct from auth.uid() then
    raise exception 'Confirm current diagnostic review before publishing' using errcode = '23514';
  end if;
  update public.assessment_versions set published_by = auth.uid(), published_at = now(), updated_at = now()
  where id = draft.id returning * into draft;
  return draft;
end;
$$;

create function private.published_course_catalogue()
returns table(course_id uuid, course_version_id uuid, title text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_phase_02_role('professor');
  return query select c.id, v.id, v.title
  from public.courses c join public.course_versions v on v.id = c.current_published_version_id
  where c.availability = 'published' and v.published_at is not null;
end;
$$;

create function private.revise_course(p_course_id uuid, p_expected_published_version_id uuid)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  course public.courses;
  original public.course_versions;
  draft public.course_versions;
  copied_assessment uuid;
  copied_question uuid;
  copied_option uuid;
  lesson_map jsonb;
  source_assessment public.assessment_versions;
  source_question public.questions;
  source_option public.question_options;
begin
  perform pg_advisory_xact_lock(5250201);
  select * into course from public.courses c where c.id = p_course_id and c.professor_id = actor for update;
  if not found then raise exception 'Course is unavailable' using errcode = '42501'; end if;
  if course.current_published_version_id is null
    or course.current_published_version_id is distinct from p_expected_published_version_id
  then raise exception 'The published version has changed' using errcode = '40001'; end if;
  select * into draft from public.course_versions v where v.course_id = course.id and v.published_at is null;
  if found then return draft; end if;

  select * into original from public.course_versions v where v.id = course.current_published_version_id;
  insert into public.course_versions (course_id, version_number, format, title, summary, completion_policy)
  values (original.course_id, original.version_number + 1, original.format,
    original.title, original.summary, original.completion_policy) returning * into draft;

  select coalesce(jsonb_object_agg(l.id, gen_random_uuid()), '{}'::jsonb) into lesson_map
  from public.lessons l where l.course_version_id = original.id;
  insert into public.lessons (id, course_version_id, position, title, body_markdown, required_for_completion)
  select (lesson_map ->> l.id::text)::uuid, draft.id, l.position, l.title, l.body_markdown, l.required_for_completion
  from public.lessons l where l.course_version_id = original.id;
  insert into public.draft_course_specialisations (course_version_id, specialisation_id)
  select draft.id, m.specialisation_id from public.course_specialisations m where m.course_id = course.id;
  insert into public.course_version_topics (course_version_id, topic_id)
  select draft.id, m.topic_id from public.course_version_topics m where m.course_version_id = original.id;
  insert into public.course_prerequisites (course_version_id, course_id, prerequisite_course_id)
  select draft.id, course.id, p.prerequisite_course_id from public.course_prerequisites p
  where p.course_version_id = original.id;

  for source_assessment in select * from public.assessment_versions v where v.course_version_id = original.id loop
    insert into public.assessment_versions (
      assessment_id, purpose, version_number, course_version_id, course_id, title, required_for_completion, policy
    ) values (
      source_assessment.assessment_id, 'course', source_assessment.version_number + 1,
      draft.id, course.id, source_assessment.title, source_assessment.required_for_completion, source_assessment.policy
    ) returning id into copied_assessment;

    for source_question in select * from public.questions q where q.assessment_version_id = source_assessment.id loop
      insert into public.questions (assessment_version_id, position, type, prompt)
      values (copied_assessment, source_question.position, source_question.type, source_question.prompt)
      returning id into copied_question;
      for source_option in select * from public.question_options o where o.question_id = source_question.id loop
        insert into public.question_options (question_id, position, text)
        values (copied_question, source_option.position, source_option.text) returning id into copied_option;
        insert into private.answer_keys (question_id, correct_option_id, explanation)
        select copied_question, copied_option, k.explanation from private.answer_keys k
        where k.question_id = source_question.id and k.correct_option_id = source_option.id;
      end loop;

      insert into public.question_topics (question_id, topic_id)
      select copied_question, t.topic_id from public.question_topics t where t.question_id = source_question.id;
      insert into public.question_lesson_refs (question_id, lesson_id, assessment_version_id, course_version_id)
      select copied_question, (lesson_map ->> r.lesson_id::text)::uuid, copied_assessment, draft.id
      from public.question_lesson_refs r where r.question_id = source_question.id;
    end loop;
  end loop;
  return draft;
end;
$$;

create function private.set_course_bookmark(p_course_id uuid, p_saved boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare actor uuid := private.require_phase_02_role('student');
begin
  if p_saved is null then raise exception 'Expected bookmark state' using errcode = '22023'; end if;
  if not p_saved then
    delete from public.course_bookmarks where student_id = actor and course_id = p_course_id;
    return false;
  end if;
  perform 1 from public.courses
  where id = p_course_id and availability = 'published' for share;
  if not found then raise exception 'Course is unavailable' using errcode = '42501'; end if;
  insert into public.course_bookmarks (student_id, course_id) values (actor, p_course_id) on conflict do nothing;
  return true;
end;
$$;

create function private.enroll_in_course(p_course_id uuid, p_expected_version_id uuid default null)
returns public.enrollments language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  enrollment public.enrollments;
  course public.courses;
begin
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 5250202));
  select * into enrollment from public.enrollments where student_id = actor and course_id = p_course_id;
  if found then return enrollment; end if;

  select * into course from public.courses where id = p_course_id and availability = 'published' for share;
  if not found or not exists (
    select 1 from public.course_versions v where v.id = course.current_published_version_id
      and v.published_at is not null
  ) then raise exception 'Course is unavailable' using errcode = '42501'; end if;
  if p_expected_version_id is not null and course.current_published_version_id <> p_expected_version_id then
    raise exception 'Confirm the current published course version' using errcode = '40001';
  end if;
  insert into public.enrollments (student_id, course_id, course_version_id)
  values (actor, course.id, course.current_published_version_id) returning * into enrollment;
  perform private.reconcile_course_completions(actor, enrollment.id);
  return enrollment;
end;
$$;

create function private.check_study_enrollment(p_enrollment_id uuid, p_student_id uuid)
returns public.enrollments language plpgsql set search_path = '' as $$
declare enrollment public.enrollments;
begin
  select e.* into enrollment from public.enrollments e
  join public.courses c on c.id = e.course_id
  join public.course_versions v on v.id = e.course_version_id
  where e.id = p_enrollment_id and e.student_id = p_student_id
    and c.availability in ('published', 'archived') and v.published_at is not null
  for share of c;
  if not found then raise exception 'Enrollment is unavailable' using errcode = '42501'; end if;
  return enrollment;
end;
$$;

-- Called under the student's transaction lock by all qualifying progress operations.
create function private.reconcile_course_completions(p_student_id uuid, p_start_enrollment_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  pending_enrollments uuid[] := array[p_start_enrollment_id];
  enrollment public.enrollments;
  pending_id uuid;
  completion_id uuid;
begin
  while cardinality(pending_enrollments) > 0 loop
    pending_id := pending_enrollments[1];
    pending_enrollments := pending_enrollments[2:];
    select e.* into enrollment
    from public.enrollments e join public.courses c on c.id = e.course_id
    join public.course_versions v on v.id = e.course_version_id
    where e.id = pending_id and e.student_id = p_student_id
      and c.availability in ('published', 'archived') and v.published_at is not null
      and not exists (select 1 from public.course_completions x where x.enrollment_id = e.id)
      and v.completion_policy = '{"version":1,"lesson_confirmation":"student"}'::jsonb
      and not exists (
        select 1 from public.lessons l where l.course_version_id = v.id
          and l.required_for_completion and not exists (
            select 1 from public.lesson_progress p where p.enrollment_id = e.id and p.lesson_id = l.id
          )
      )
      and not exists (
        select 1 from public.assessment_versions a where a.course_version_id = v.id
          and a.required_for_completion and not exists (
            select 1 from public.assessment_attempts t where t.enrollment_id = e.id
              and t.assessment_version_id = a.id and t.passed
          )
      )
      and not exists (
        select 1 from public.course_prerequisites p where p.course_version_id = v.id
          and not exists (
            select 1 from public.course_completions x
            where x.student_id = p_student_id and x.course_id = p.prerequisite_course_id
          )
      )
    for share of c;
    if not found then continue; end if;

    insert into public.course_completions (student_id, course_id, course_version_id, enrollment_id)
    values (p_student_id, enrollment.course_id, enrollment.course_version_id, enrollment.id)
    returning id into completion_id;

    insert into public.completion_assessment_evidence
      (completion_id, assessment_version_id, attempt_id, enrollment_id, course_version_id)
    select distinct on (v.id) completion_id, v.id, t.id, enrollment.id, enrollment.course_version_id
    from public.assessment_versions v join public.assessment_attempts t on t.assessment_version_id = v.id
    where v.course_version_id = enrollment.course_version_id and v.required_for_completion
      and t.enrollment_id = enrollment.id and t.passed
    order by v.id, t.attempt_number;

    pending_enrollments := pending_enrollments || array(
      select e.id from public.course_prerequisites p
      join public.enrollments e on e.course_version_id = p.course_version_id
      where p.prerequisite_course_id = enrollment.course_id and e.student_id = p_student_id
    );
  end loop;
end;
$$;

create function private.verify_course_completion(p_enrollment_id uuid) returns public.course_completions
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  completion public.course_completions;
begin
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 5250202));
  if not exists (select 1 from public.enrollments where id = p_enrollment_id and student_id = actor) then
    raise exception 'Enrollment is unavailable' using errcode = '42501';
  end if;
  select * into completion from public.course_completions where enrollment_id = p_enrollment_id;
  if found then return completion; end if;

  perform private.reconcile_course_completions(actor, p_enrollment_id);
  select * into completion from public.course_completions where enrollment_id = p_enrollment_id;
  if not found then return null; end if;
  return completion;
end;
$$;

create function private.confirm_lesson(p_enrollment_id uuid, p_lesson_id uuid) returns public.lesson_progress
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  enrollment public.enrollments;
  progress public.lesson_progress;
begin
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 5250202));
  enrollment := private.check_study_enrollment(p_enrollment_id, actor);
  if not exists (
    select 1 from public.lessons l join public.course_versions v on v.id = l.course_version_id
    where l.id = p_lesson_id and l.course_version_id = enrollment.course_version_id
      and l.required_for_completion and v.completion_policy = '{"version":1,"lesson_confirmation":"student"}'::jsonb
  ) then raise exception 'Required lesson is unavailable in this enrollment' using errcode = '42501'; end if;

  insert into public.lesson_progress (enrollment_id, lesson_id, course_version_id)
  values (enrollment.id, p_lesson_id, enrollment.course_version_id) on conflict do nothing;
  select * into progress from public.lesson_progress where enrollment_id = enrollment.id and lesson_id = p_lesson_id;
  perform private.reconcile_course_completions(actor, enrollment.id);
  return progress;
end;
$$;

create function private.delete_assessment_draft(p_version_id uuid, p_expected_revision integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare draft public.assessment_versions := private.lock_assessment_draft(p_version_id);
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  delete from public.assessment_versions where id = draft.id;
  if draft.purpose = 'course' then
    delete from public.assessments a where a.id = draft.assessment_id
      and not exists (select 1 from public.assessment_versions v where v.assessment_id = a.id);
  end if;
  return draft.id;
end;
$$;

create function private.start_assessment_attempt(p_version_id uuid, p_enrollment_id uuid default null)
returns public.assessment_attempts language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  version public.assessment_versions;
  enrollment public.enrollments;
  attempt public.assessment_attempts;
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

    -- Do not start a superseded diagnostic version or race its replacement.
    perform 1 from public.assessments where id = version.assessment_id for share;
    if exists (
      select 1 from public.assessment_versions v where v.assessment_id = version.assessment_id
        and v.published_at is not null and v.version_number > version.version_number
    ) then raise exception 'Select the current diagnostic version' using errcode = '40001'; end if;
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

create function private.lock_student_attempt(p_attempt_id uuid, p_student_id uuid) returns public.assessment_attempts
language plpgsql set search_path = '' as $$
declare attempt public.assessment_attempts;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_student_id::text, 5250202));
  select * into attempt from public.assessment_attempts
  where id = p_attempt_id and student_id = p_student_id for update;
  if not found then raise exception 'Attempt is unavailable' using errcode = '42501'; end if;
  if attempt.submitted_at is null and attempt.purpose = 'course' then
    perform private.check_study_enrollment(attempt.enrollment_id, p_student_id);
  end if;
  return attempt;
end;
$$;

create function private.save_attempt_answer(p_attempt_id uuid, p_question_id uuid, p_selected_option_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  attempt public.assessment_attempts := private.lock_student_attempt(p_attempt_id, actor);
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
    insert into public.attempt_answers (attempt_id, assessment_version_id, question_id, selected_option_id)
    values (attempt.id, attempt.assessment_version_id, p_question_id, p_selected_option_id)
    on conflict (attempt_id, question_id) do update set selected_option_id = excluded.selected_option_id,
      updated_at = now();
  end if;
  update public.assessment_attempts set updated_at = now() where id = attempt.id;
  return attempt.id;
end;
$$;

create function private.finalize_assessment_attempt(p_attempt_id uuid) returns public.assessment_attempts
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('student');
  attempt public.assessment_attempts := private.lock_student_attempt(p_attempt_id, actor);
  version public.assessment_versions;
  total_questions integer;
  total_answers integer;
  total_keys integer;
  total_correct integer;
begin
  if attempt.submitted_at is not null then return attempt; end if;
  select * into version from public.assessment_versions v
  where v.id = attempt.assessment_version_id and v.published_at is not null;
  if not found then raise exception 'Assessment version is unavailable' using errcode = '42501'; end if;

  select count(*), count(a.selected_option_id), count(k.correct_option_id),
    count(*) filter (where a.selected_option_id = k.correct_option_id)
  into total_questions, total_answers, total_keys, total_correct
  from public.questions q
  left join public.attempt_answers a on a.question_id = q.id and a.attempt_id = attempt.id
  left join private.answer_keys k on k.question_id = q.id
  where q.assessment_version_id = version.id;
  if total_questions = 0 or total_keys <> total_questions then
    raise exception 'Reviewed grading information is unavailable' using errcode = '55000';
  end if;
  if total_answers <> total_questions then
    raise exception 'Answer every question before submitting' using errcode = '23514';
  end if;

  insert into public.attempt_topic_results (attempt_id, topic_id, correct_count, question_count)
  select attempt.id, m.topic_id,
    count(*) filter (where a.selected_option_id = k.correct_option_id), count(*)
  from public.attempt_answers a
  join private.answer_keys k on k.question_id = a.question_id
  join public.question_topics m on m.question_id = a.question_id
  where a.attempt_id = attempt.id group by m.topic_id;

  update public.assessment_attempts set submitted_at = now(), updated_at = now(),
    correct_count = total_correct, question_count = total_questions,
    passed = case when version.purpose = 'course' then
      100 * total_correct::numeric >= (version.policy ->> 'passing_percentage')::numeric * total_questions
    end
  where id = attempt.id returning * into attempt;

  if attempt.enrollment_id is not null then
    perform private.reconcile_course_completions(actor, attempt.enrollment_id);
  end if;
  return attempt;
end;
$$;

create function private.attempt_feedback_available(p_attempt_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assessment_attempts t
    join public.assessment_versions v on v.id = t.assessment_version_id
    where t.id = p_attempt_id and t.student_id = auth.uid() and t.submitted_at is not null
      and private.current_access_role() = 'student' and (
        v.policy ->> 'feedback' = 'immediate'
        or (v.policy ->> 'feedback' = 'after_attempt_limit' and exists (
          select 1 from public.assessment_attempts last_attempt
          where last_attempt.student_id = t.student_id and last_attempt.assessment_version_id = v.id
            and last_attempt.attempt_number = case when jsonb_typeof(v.policy -> 'attempt_limit') = 'number'
              then (v.policy ->> 'attempt_limit')::integer end
            and last_attempt.submitted_at is not null
        ))
      )
  );
$$;

revoke all on function private.attempt_feedback_available(uuid) from public, anon, authenticated, service_role;
grant execute on function private.attempt_feedback_available(uuid) to authenticated;

create policy attempt_topic_results_read on public.attempt_topic_results for select to authenticated using (
  exists (
    select 1 from public.assessment_attempts a where a.id = attempt_topic_results.attempt_id
      and a.submitted_at is not null and (a.purpose = 'diagnostic' or private.attempt_feedback_available(a.id))
  )
);

create function private.assessment_feedback(p_attempt_id uuid)
returns table(
  question_id uuid, correct_option_id uuid, explanation text,
  prompt text, correct_option_text text, selected_option_text text
)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := private.require_phase_02_role('student');
begin
  if not exists (select 1 from public.assessment_attempts t where t.id = p_attempt_id and t.student_id = actor) then
    raise exception 'Attempt is unavailable' using errcode = '42501';
  end if;
  if not private.attempt_feedback_available(p_attempt_id) then return; end if;
  return query select a.question_id, k.correct_option_id, k.explanation, q.prompt, correct.text, selected.text
  from public.attempt_answers a
  join private.answer_keys k on k.question_id = a.question_id
  join public.questions q on q.id = a.question_id
  join public.question_options correct on correct.id = k.correct_option_id
  join public.question_options selected on selected.id = a.selected_option_id
  where a.attempt_id = p_attempt_id order by q.position;
end;
$$;

create function private.diagnostic_topics(p_version_id uuid)
returns table(topic_id uuid, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_phase_02_role('student');
  if not private.can_read_assessment_version(p_version_id, true) or not exists (
    select 1 from public.assessment_versions v where v.id = p_version_id and v.purpose = 'diagnostic'
  ) then raise exception 'Diagnostic is unavailable' using errcode = '42501'; end if;
  return query
    select distinct t.id, t.name from public.topics t
    join public.question_topics m on m.topic_id = t.id join public.questions q on q.id = m.question_id
    where q.assessment_version_id = p_version_id order by t.name, t.id;
end;
$$;

create function public.diagnostic_topics(p_version_id uuid)
returns table(topic_id uuid, name text)
language sql stable security invoker set search_path = '' as $$
  select * from private.diagnostic_topics($1);
$$;

revoke all on function private.diagnostic_topics(uuid), public.diagnostic_topics(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.diagnostic_topics(uuid), public.diagnostic_topics(uuid) to authenticated;

-- PostgREST sees invoker wrappers only. Private operations independently check current access.
create function public.create_course_draft(p_title text)
returns public.course_versions language sql security invoker set search_path = '' as $$
  select private.create_course_draft($1);
$$;

create function public.save_course_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.course_versions language sql security invoker set search_path = '' as $$
  select private.save_course_draft($1, $2, $3);
$$;

create function public.delete_course_draft(p_version_id uuid, p_expected_revision integer)
returns uuid language sql security invoker set search_path = '' as $$
  select private.delete_course_draft($1, $2);
$$;

create function public.review_course_draft(p_version_id uuid, p_expected_revision integer)
returns public.course_versions language sql security invoker set search_path = '' as $$
  select private.review_course_draft($1, $2);
$$;

create function public.publish_course(p_version_id uuid, p_expected_revision integer, p_expected_assessment_revisions jsonb)
returns public.course_versions language sql security invoker set search_path = '' as $$
  select private.publish_course($1, $2, $3);
$$;

create function public.revise_course(p_course_id uuid, p_expected_published_version_id uuid)
returns public.course_versions language sql security invoker set search_path = '' as $$
  select private.revise_course($1, $2);
$$;

create function public.published_course_catalogue()
returns table(course_id uuid, course_version_id uuid, title text) language sql stable security invoker set search_path = '' as $$
  select * from private.published_course_catalogue();
$$;

create function public.create_assessment_draft(p_course_version_id uuid, p_expected_revision integer)
returns public.assessment_versions language sql security invoker set search_path = '' as $$
  select private.create_assessment_draft($1, $2);
$$;

create function public.delete_assessment_draft(p_version_id uuid, p_expected_revision integer)
returns uuid language sql security invoker set search_path = '' as $$
  select private.delete_assessment_draft($1, $2);
$$;

create function public.create_diagnostic_draft()
returns public.assessment_versions language sql security invoker set search_path = '' as $$
  select private.create_diagnostic_draft();
$$;

create function public.save_assessment_draft(p_version_id uuid, p_expected_revision integer, p_changes jsonb)
returns public.assessment_versions language sql security invoker set search_path = '' as $$
  select private.save_assessment_draft($1, $2, $3);
$$;

create function public.review_assessment_draft(p_version_id uuid, p_expected_revision integer)
returns public.assessment_versions language sql security invoker set search_path = '' as $$
  select private.review_assessment_draft($1, $2);
$$;

create function public.publish_diagnostic(p_version_id uuid, p_expected_revision integer)
returns public.assessment_versions language sql security invoker set search_path = '' as $$
  select private.publish_diagnostic($1, $2);
$$;

create function public.assessment_author_keys(p_version_id uuid)
returns table(question_id uuid, correct_option_id uuid, explanation text) language sql stable security invoker set search_path = '' as $$
  select * from private.assessment_author_keys($1);
$$;

create function public.set_course_bookmark(p_course_id uuid, p_saved boolean)
returns boolean language sql security invoker set search_path = '' as $$
  select private.set_course_bookmark($1, $2);
$$;

create function public.enroll_in_course(p_course_id uuid, p_expected_version_id uuid default null)
returns public.enrollments language sql security invoker set search_path = '' as $$
  select private.enroll_in_course($1, $2);
$$;

create function public.verify_course_completion(p_enrollment_id uuid)
returns public.course_completions language sql security invoker set search_path = '' as $$
  select private.verify_course_completion($1);
$$;

create function public.confirm_lesson(p_enrollment_id uuid, p_lesson_id uuid)
returns public.lesson_progress language sql security invoker set search_path = '' as $$
  select private.confirm_lesson($1, $2);
$$;

create function public.start_assessment_attempt(p_version_id uuid, p_enrollment_id uuid default null)
returns public.assessment_attempts language sql security invoker set search_path = '' as $$
  select private.start_assessment_attempt($1, $2);
$$;

create function public.save_attempt_answer(p_attempt_id uuid, p_question_id uuid, p_selected_option_id uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select private.save_attempt_answer($1, $2, $3);
$$;

create function public.finalize_assessment_attempt(p_attempt_id uuid)
returns public.assessment_attempts language sql security invoker set search_path = '' as $$
  select private.finalize_assessment_attempt($1);
$$;

create function public.assessment_feedback(p_attempt_id uuid)
returns table(
  question_id uuid, correct_option_id uuid, explanation text,
  prompt text, correct_option_text text, selected_option_text text
)
language sql stable security invoker set search_path = '' as $$
  select * from private.assessment_feedback($1);
$$;

revoke all on function
  private.create_course_draft(text),
  public.create_course_draft(text),
  private.save_course_draft(uuid, integer, jsonb),
  public.save_course_draft(uuid, integer, jsonb),
  private.delete_course_draft(uuid, integer),
  public.delete_course_draft(uuid, integer),
  private.review_course_draft(uuid, integer),
  public.review_course_draft(uuid, integer),
  private.publish_course(uuid, integer, jsonb),
  public.publish_course(uuid, integer, jsonb),
  private.revise_course(uuid, uuid),
  public.revise_course(uuid, uuid),
  private.published_course_catalogue(),
  public.published_course_catalogue(),
  private.create_assessment_draft(uuid, integer),
  public.create_assessment_draft(uuid, integer),
  private.delete_assessment_draft(uuid, integer),
  public.delete_assessment_draft(uuid, integer),
  private.create_diagnostic_draft(),
  public.create_diagnostic_draft(),
  private.save_assessment_draft(uuid, integer, jsonb),
  public.save_assessment_draft(uuid, integer, jsonb),
  private.review_assessment_draft(uuid, integer),
  public.review_assessment_draft(uuid, integer),
  private.publish_diagnostic(uuid, integer),
  public.publish_diagnostic(uuid, integer),
  private.assessment_author_keys(uuid),
  public.assessment_author_keys(uuid),
  private.set_course_bookmark(uuid, boolean),
  public.set_course_bookmark(uuid, boolean),
  private.enroll_in_course(uuid, uuid),
  public.enroll_in_course(uuid, uuid),
  private.verify_course_completion(uuid),
  public.verify_course_completion(uuid),
  private.confirm_lesson(uuid, uuid),
  public.confirm_lesson(uuid, uuid),
  private.start_assessment_attempt(uuid, uuid),
  public.start_assessment_attempt(uuid, uuid),
  private.save_attempt_answer(uuid, uuid, uuid),
  public.save_attempt_answer(uuid, uuid, uuid),
  private.finalize_assessment_attempt(uuid),
  public.finalize_assessment_attempt(uuid),
  private.assessment_feedback(uuid),
  public.assessment_feedback(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  private.create_course_draft(text),
  public.create_course_draft(text),
  private.save_course_draft(uuid, integer, jsonb),
  public.save_course_draft(uuid, integer, jsonb),
  private.delete_course_draft(uuid, integer),
  public.delete_course_draft(uuid, integer),
  private.review_course_draft(uuid, integer),
  public.review_course_draft(uuid, integer),
  private.publish_course(uuid, integer, jsonb),
  public.publish_course(uuid, integer, jsonb),
  private.revise_course(uuid, uuid),
  public.revise_course(uuid, uuid),
  private.published_course_catalogue(),
  public.published_course_catalogue(),
  private.create_assessment_draft(uuid, integer),
  public.create_assessment_draft(uuid, integer),
  private.delete_assessment_draft(uuid, integer),
  public.delete_assessment_draft(uuid, integer),
  private.create_diagnostic_draft(),
  public.create_diagnostic_draft(),
  private.save_assessment_draft(uuid, integer, jsonb),
  public.save_assessment_draft(uuid, integer, jsonb),
  private.review_assessment_draft(uuid, integer),
  public.review_assessment_draft(uuid, integer),
  private.publish_diagnostic(uuid, integer),
  public.publish_diagnostic(uuid, integer),
  private.assessment_author_keys(uuid),
  public.assessment_author_keys(uuid),
  private.set_course_bookmark(uuid, boolean),
  public.set_course_bookmark(uuid, boolean),
  private.enroll_in_course(uuid, uuid),
  public.enroll_in_course(uuid, uuid),
  private.verify_course_completion(uuid),
  public.verify_course_completion(uuid),
  private.confirm_lesson(uuid, uuid),
  public.confirm_lesson(uuid, uuid),
  private.start_assessment_attempt(uuid, uuid),
  public.start_assessment_attempt(uuid, uuid),
  private.save_attempt_answer(uuid, uuid, uuid),
  public.save_attempt_answer(uuid, uuid, uuid),
  private.finalize_assessment_attempt(uuid),
  public.finalize_assessment_attempt(uuid),
  private.assessment_feedback(uuid),
  public.assessment_feedback(uuid)
  to authenticated;

revoke all on function
  private.require_phase_02_role(text),
  private.lock_course_draft(uuid),
  private.check_draft_revision(integer, integer, timestamptz),
  private.validate_course_prerequisites(uuid, uuid),
  private.lock_assessment_draft(uuid),
  private.check_study_enrollment(uuid, uuid),
  private.reconcile_course_completions(uuid, uuid),
  private.lock_student_attempt(uuid, uuid)
  from public, anon, authenticated, service_role;
