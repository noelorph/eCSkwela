select pgmq.create('recommendation');

create table private.learning_paths (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id),
  request_key uuid not null,
  title text not null default 'New learning path',
  accepted_revision_id uuid,
  deleted_at timestamptz,
  archived_at timestamptz,
  archived_by uuid references public.profiles(id),
  archive_reason text,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (student_id, request_key),
  unique (id, student_id),
  check ((archived_at is null and archived_by is null and archive_reason is null)
    or (archived_at is not null and archived_by is not null and nullif(btrim(archive_reason), '') is not null))
);

create table private.path_revisions (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references private.learning_paths(id),
  revision_number integer not null check (revision_number > 0),
  prior_revision_id uuid,
  schema_version integer not null check (schema_version = 1),
  specialisation_id uuid not null references public.specialisations(id),
  explanation text not null check (btrim(explanation) <> ''),
  catalogue_gaps text[] not null,
  evidence_refs text[] not null,
  evidence_snapshot jsonb not null,
  catalogue_context jsonb not null,
  accepted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (path_id, revision_number),
  unique (path_id, id),
  foreign key (path_id, prior_revision_id) references private.path_revisions(path_id, id)
);
alter table private.learning_paths add foreign key (id, accepted_revision_id)
  references private.path_revisions(path_id, id);

create table private.path_nodes (
  revision_id uuid not null references private.path_revisions(id),
  course_id uuid not null,
  course_version_id uuid not null,
  position integer not null check (position > 0),
  reason text not null check (btrim(reason) <> ''),
  evidence_refs text[] not null,
  optional_practice boolean not null,
  primary key (revision_id, course_id),
  unique (revision_id, position),
  foreign key (course_version_id, course_id) references public.course_versions(id, course_id)
);

create table private.path_edges (
  revision_id uuid not null,
  from_course_id uuid not null,
  to_course_id uuid not null,
  primary key (revision_id, from_course_id, to_course_id),
  foreign key (revision_id, from_course_id) references private.path_nodes(revision_id, course_id),
  foreign key (revision_id, to_course_id) references private.path_nodes(revision_id, course_id),
  check (from_course_id <> to_course_id)
);

create table private.path_turns (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references private.learning_paths(id),
  ordinal bigint generated always as identity,
  revision_id uuid,
  role text not null check (role in ('student', 'assistant')),
  body text not null check (btrim(body) <> ''),
  request_key uuid,
  request_input jsonb,
  request_result jsonb,
  unique (path_id, id),
  unique (path_id, request_key),
  unique (path_id, ordinal),
  foreign key (path_id, revision_id) references private.path_revisions(path_id, id)
);

create table private.recommendation_requests (
  job_id uuid primary key references public.processing_jobs(id),
  path_id uuid not null references private.learning_paths(id),
  turn_id uuid not null unique,
  session_id uuid not null,
  queue_message_id bigint not null unique,
  expected_latest_id uuid,
  expected_accepted_id uuid,
  evidence_snapshot jsonb not null,
  context jsonb not null,
  refresher boolean not null,
  outcome_message text,
  foreign key (path_id, turn_id) references private.path_turns(path_id, id),
  foreign key (path_id, expected_latest_id) references private.path_revisions(path_id, id),
  foreign key (path_id, expected_accepted_id) references private.path_revisions(path_id, id)
);

create index learning_paths_owner_idx on private.learning_paths (student_id, updated_at desc, id)
  where deleted_at is null and archived_at is null;
create index recommendation_requests_path_idx on private.recommendation_requests (path_id, job_id);
create index path_nodes_version_idx on private.path_nodes (course_version_id, course_id);
create index path_edges_target_idx on private.path_edges (revision_id, to_course_id);

alter table private.learning_paths enable row level security;
alter table private.path_revisions enable row level security;
alter table private.path_nodes enable row level security;
alter table private.path_edges enable row level security;
alter table private.path_turns enable row level security;
alter table private.recommendation_requests enable row level security;
revoke all on private.learning_paths, private.path_revisions, private.path_nodes, private.path_edges,
  private.path_turns, private.recommendation_requests from public, anon, authenticated, service_role;

insert into private.ai_budgets (id, scope, simulated, limit_usd, test_limit_usd, dispatch_status)
values ('2c40b937-e77e-4736-8b0c-d36dbf62ea7b', 'ecskwela-test-2c40b937-e77e-4736-8b0c-d36dbf62ea7b',
  true, 2, 2, 'enabled');

create function private.path_student_session(p_student_id uuid, p_session_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from private.account_access a
    join auth.users u on u.id = a.profile_id
    join auth.sessions s on s.user_id = u.id
    where a.profile_id = p_student_id and s.id = p_session_id and u.email_confirmed_at is not null
      and (s.not_after is null or s.not_after > statement_timestamp())
      and a.role = 'student' and a.approval_status = 'approved' and a.account_status = 'active'
  );
$$;

create function private.path_catalogue(p_student_id uuid, p_specialisation_id uuid, p_course_ids uuid[] default null)
returns jsonb language sql stable set search_path = '' as $$
  with recursive eligible as (
    select c.id, v.id as version_id, v.title,
      exists (
        select 1 from public.course_specialisations cs where cs.course_id = c.id
          and cs.specialisation_id = p_specialisation_id
      ) as in_specialisation
    from public.courses c
    left join public.enrollments e on e.course_id = c.id and e.student_id = p_student_id
    join public.course_versions v on v.id = coalesce(e.course_version_id, c.current_published_version_id)
      and v.published_at is not null
    where c.availability = 'published'
  ), applicable as (
    select e.* from eligible e
    where case when p_course_ids is null then e.in_specialisation else e.id = any(p_course_ids) end
    union
    select e.* from applicable a
    join public.course_prerequisites p on p.course_version_id = a.version_id
    join eligible e on e.id = p.prerequisite_course_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'courseId', a.id, 'courseVersionId', a.version_id, 'title', a.title,
    'inSpecialisation', a.in_specialisation, 'prerequisiteCourseIds', coalesce((
      select jsonb_agg(p.prerequisite_course_id order by p.prerequisite_course_id)
      from public.course_prerequisites p where p.course_version_id = a.version_id
    ), '[]'::jsonb)
  ) order by a.id), '[]'::jsonb) from applicable a;
$$;

create function private.path_catalogue_matches(
  p_student_id uuid, p_specialisation_id uuid, p_expected jsonb, p_course_ids uuid[] default null
) returns boolean language plpgsql set search_path = '' as $$
declare
  current_catalogue jsonb;
begin
  -- Enrollment takes the same student lock before its course lock.
  perform pg_advisory_xact_lock(hashtextextended(p_student_id::text, 5250202));
  perform c.id from public.courses c where c.id in (
    select (item->>'courseId')::uuid from jsonb_array_elements(p_expected) item
    union
    select prerequisites.value::uuid from jsonb_array_elements(p_expected) item
      cross join lateral jsonb_array_elements_text(item->'prerequisiteCourseIds') as prerequisites(value)
  ) order by c.id for share;
  current_catalogue := private.path_catalogue(p_student_id, p_specialisation_id, p_course_ids);
  if p_course_ids is null then return current_catalogue = p_expected; end if;
  return current_catalogue = (
    with recursive expected_items as (
      select item from jsonb_array_elements(p_expected) item
    ), expected_closure as (
      select item from expected_items where (item->>'courseId')::uuid = any(p_course_ids)
      union
      select dependency.item from expected_closure parent
      cross join lateral jsonb_array_elements_text(parent.item->'prerequisiteCourseIds') as prerequisites(id)
      join expected_items dependency on dependency.item->>'courseId' = prerequisites.id
    )
    select coalesce(jsonb_agg(item order by item->>'courseId'), '[]'::jsonb) from expected_closure
  ) and not exists (
    select 1 from unnest(p_course_ids) id where not exists (
      select 1 from jsonb_array_elements(current_catalogue) c where (c->>'courseId')::uuid = id
    )
  );
end;
$$;

create function private.path_feedback_released(p_version_id uuid, p_student_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.assessment_versions v where v.id = p_version_id
      and (v.policy->>'feedback' = 'immediate' or (
        v.policy->>'feedback' = 'after_attempt_limit' and exists (
          select 1 from public.assessment_attempts a where a.student_id = p_student_id
            and a.assessment_version_id = v.id and a.submitted_at is not null
            and a.attempt_number = case when jsonb_typeof(v.policy->'attempt_limit') = 'number'
              then (v.policy->>'attempt_limit')::integer end
        )
      ))
  );
$$;

create function private.path_context_evidence(p_snapshot jsonb, p_student_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('ref', entry->>'ref', 'kind', entry->>'kind') ||
    case entry->>'kind'
      when 'interest' then jsonb_build_object('text', entry->>'text', 'relevant',
        entry->>'text' ~* '(data science|data analys[ie]s|python|exploratory data|statistics)')
      when 'claimed_skill' then jsonb_build_object('text', entry->>'text', 'relevant',
        entry->>'text' ~* '(data science|data analys[ie]s|python|exploratory data|statistics)')
      when 'diagnostic' then jsonb_build_object('topics', coalesce((
        select jsonb_agg(jsonb_build_object('name', t.name,
          'correctCount', topic->'correct_count', 'questionCount', topic->'question_count') order by t.id)
        from jsonb_array_elements(entry->'topic_results') topic
        join public.topics t on t.id = (topic->>'topic_id')::uuid
        where private.path_feedback_released((entry->>'assessment_version_id')::uuid, p_student_id)
      ), '[]'::jsonb))
      when 'course_assessment' then jsonb_build_object('courseId', entry->'course_id', 'passed',
        case when private.path_feedback_released((entry->>'assessment_version_id')::uuid, p_student_id)
          then entry->'passed' else null end)
      when 'completion' then jsonb_strip_nulls(jsonb_build_object('courseId', entry->'course_id', 'courseTitle', (
        select v.title from public.course_versions v where v.id = (entry->>'course_version_id')::uuid
          and v.course_id = (entry->>'course_id')::uuid
      )))
    end order by position), '[]'::jsonb)
    from jsonb_array_elements(p_snapshot->'entries') with ordinality as evidence(entry, position)
    where entry->>'kind' not in ('interest', 'claimed_skill')
      or entry->>'text' ~* '(data science|data analys[ie]s|python|exploratory data|statistics)';
$$;

create function private.path_revision_graph(p_revision_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'schema_version', r.schema_version, 'specialisation_id', r.specialisation_id,
    'explanation', r.explanation, 'catalogue_gaps', r.catalogue_gaps, 'evidence_refs', r.evidence_refs,
    'nodes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'course_id', n.course_id, 'course_version_id', n.course_version_id,
        'position', n.position, 'reason', n.reason, 'evidence_refs', n.evidence_refs
      ) order by n.position)
      from private.path_nodes n where n.revision_id = r.id
    ), '[]'::jsonb),
    'edges', coalesce((
      select jsonb_agg(jsonb_build_object('from_course_id', e.from_course_id, 'to_course_id', e.to_course_id)
        order by e.from_course_id, e.to_course_id)
      from private.path_edges e where e.revision_id = r.id
    ), '[]'::jsonb)
  ) from private.path_revisions r where r.id = p_revision_id;
$$;

create function private.path_revision_view(p_revision_id uuid, p_student_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p_revision_id, 'explanation', graph->'explanation', 'catalogueGaps', graph->'catalogue_gaps',
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'courseId', n.course_id, 'courseVersionId', n.course_version_id, 'title', v.title, 'reason', n.reason,
        'optionalPractice', metadata.optional_practice,
        'isAvailable', c.availability = 'published' or (c.availability = 'archived' and e.id is not null),
        'progress', case when completion.id is not null then 'completed'
          when e.id is not null then 'in_progress' else 'not_started' end,
        'prerequisites', coalesce((
          select jsonb_agg(jsonb_build_object('courseId', pc.id, 'title', coalesce(pv.title, 'Unavailable prerequisite'),
            'satisfied', exists (select 1 from public.course_completions cc
              where cc.student_id = p_student_id and cc.course_id = pc.id)) order by pc.id)
          from public.course_prerequisites p
          join public.courses pc on pc.id = p.prerequisite_course_id
          left join public.enrollments pe on pe.course_id = pc.id and pe.student_id = p_student_id
          left join public.course_versions pv
            on pv.id = case when pc.availability = 'published' then coalesce(pe.course_version_id, pc.current_published_version_id)
              when pc.availability = 'archived' then pe.course_version_id end
            and pv.published_at is not null
          where p.course_version_id = coalesce(e.course_version_id, c.current_published_version_id, n.course_version_id)
        ), '[]'::jsonb)
      ) order by n.position)
      from jsonb_to_recordset(graph->'nodes') as n(course_id uuid, course_version_id uuid, position integer, reason text)
      join private.path_nodes metadata on metadata.revision_id = p_revision_id and metadata.course_id = n.course_id
      join public.course_versions v on v.id = n.course_version_id
      join public.courses c on c.id = n.course_id
      left join public.enrollments e on e.course_id = n.course_id and e.student_id = p_student_id
      left join public.course_completions completion on completion.course_id = n.course_id
        and completion.student_id = p_student_id
    ), '[]'::jsonb),
    'edges', coalesce((
      select jsonb_agg(jsonb_build_object('fromCourseId', e->'from_course_id', 'toCourseId', e->'to_course_id') order by position)
      from jsonb_array_elements(graph->'edges') with ordinality as edges(e, position)
    ), '[]'::jsonb)
  ) from (select private.path_revision_graph(p_revision_id) as graph) data where graph is not null;
$$;

create function private.path_job_outcome(p_job public.processing_jobs, p_message text)
returns jsonb language sql volatile set search_path = '' as $$
  select case
    when p_job.state = 'succeeded' then jsonb_strip_nulls(jsonb_build_object('status', 'succeeded', 'message', p_message))
    when (p_job.deadline_at <= clock_timestamp() and p_job.state in ('queued', 'running')) or p_job.failure_code = 'timed_out'
      then '{"status":"failed","message":"The preview timed out. Send a new request to retry."}'::jsonb
    when p_job.state = 'failed' then jsonb_build_object('status', 'failed', 'message', coalesce(p_message,
      'The preview could not be prepared. Send a new request to retry.'))
    else '{"status":"pending"}'::jsonb end;
$$;

create function public.operate_path_workspace(p_student_id uuid, p_session_id uuid, p_operation text, p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  path private.learning_paths;
  latest private.path_revisions;
  prior_turn private.path_turns;
  job public.processing_jobs;
  budget private.ai_budgets;
  turn_id uuid;
  job_id uuid;
  retry_id uuid;
  selected_revision_id uuid := (p_input->>'displayedRevisionId')::uuid;
  selected_course_id uuid := (p_input->>'courseId')::uuid;
  key uuid := (p_input->>'requestKey')::uuid;
  turn_body text := btrim(p_input->>'text');
  goal text;
  reply text;
  outcome text := 'answered';
  result jsonb;
  evidence jsonb;
  context jsonb;
  admitted_at timestamptz;
  refresher boolean;
  spec_id uuid;
begin
  if not private.path_student_session(p_student_id, p_session_id) then
    return '{"status":"access_denied"}';
  end if;

  if p_operation = 'index' then
    return jsonb_build_object('status', 'ready', 'value', jsonb_build_object(
      'saved', coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'updatedAt', p.updated_at)
          order by p.updated_at desc, p.id)
        from private.learning_paths p where p.student_id = p_student_id
          and p.deleted_at is null and p.archived_at is null and p.accepted_revision_id is not null
      ), '[]'::jsonb),
      'latestPreview', (
        select jsonb_build_object('id', p.id, 'title', p.title, 'updatedAt', p.updated_at)
        from private.learning_paths p where p.student_id = p_student_id
          and p.deleted_at is null and p.archived_at is null and p.accepted_revision_id is null
        order by p.updated_at desc, p.id limit 1
      )
    ));
  end if;

  if p_operation = 'create' then
    insert into private.learning_paths (student_id, request_key) values (p_student_id, key)
      on conflict (student_id, request_key) do nothing;
    select * into strict path from private.learning_paths p where p.student_id = p_student_id and p.request_key = key;
    if path.deleted_at is not null or path.archived_at is not null then return '{"status":"conflict"}'; end if;
    return jsonb_build_object('status', 'created', 'pathId', path.id);
  end if;

  if p_operation in ('read', 'job') then
    select * into path from private.learning_paths p where p.id = (p_input->>'pathId')::uuid
      and p.student_id = p_student_id and p.deleted_at is null and p.archived_at is null;
  else
    select * into path from private.learning_paths p where p.id = (p_input->>'pathId')::uuid
      and p.student_id = p_student_id and p.deleted_at is null and p.archived_at is null for update;
  end if;
  if not found then return '{"status":"not_found"}'; end if;
  if not private.path_student_session(p_student_id, p_session_id) then return '{"status":"access_denied"}'; end if;

  select * into latest from private.path_revisions r where r.path_id = path.id order by r.revision_number desc limit 1;

  if p_operation = 'read' then
    return jsonb_build_object('status', 'ready', 'value', jsonb_build_object(
      'id', path.id, 'title', path.title, 'accepted', private.path_revision_view(path.accepted_revision_id, p_student_id),
      'latest', private.path_revision_view(latest.id, p_student_id),
      'turns', coalesce((
        select jsonb_agg(jsonb_build_object('id', t.id, 'role', t.role, 'text', t.body, 'revisionId', t.revision_id)
          order by t.ordinal)
        from private.path_turns t where t.path_id = path.id
      ), '[]'::jsonb),
      'diagnosticRequired', coalesce((
        select (t.request_result->>'status') = 'diagnostic_required'
        from private.path_turns t where t.path_id = path.id
          and t.request_result->>'status' in ('queued', 'diagnostic_required')
        order by t.ordinal desc limit 1
      ), false),
      'latestJob', (
        select private.path_job_outcome(j, r.outcome_message) || jsonb_build_object('jobId', j.id, 'requestText', t.body)
        from private.recommendation_requests r
        join public.processing_jobs j on j.id = r.job_id
        join private.path_turns t on t.id = r.turn_id
        where r.path_id = path.id order by t.ordinal desc limit 1
      )
    ));
  end if;

  if p_operation = 'job' then
    select j.* into job from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
    where r.path_id = path.id and r.job_id = (p_input->>'jobId')::uuid;
    if not found then return '{"status":"not_found"}'; end if;
    select r.outcome_message into reply from private.recommendation_requests r where r.job_id = job.id;
    return private.path_job_outcome(job, reply);
  end if;

  if p_operation = 'delete' then
    update private.learning_paths set deleted_at = clock_timestamp(), updated_at = clock_timestamp() where id = path.id;
    return '{"status":"deleted"}';
  end if;

  if p_operation = 'accept' then
    selected_revision_id := (p_input->>'revisionId')::uuid;
    if path.accepted_revision_id = selected_revision_id then return '{"status":"accepted"}'; end if;
    if path.accepted_revision_id is distinct from (p_input->>'expectedAcceptedRevisionId')::uuid
      or latest.id is distinct from selected_revision_id then
      return '{"status":"conflict","message":"The path changed. Reload it before accepting a preview."}';
    end if;
    if not private.path_catalogue_matches(p_student_id, latest.specialisation_id, latest.catalogue_context,
      array(select n.course_id from private.path_nodes n where n.revision_id = latest.id)) then
      return '{"status":"stale","message":"A course version, prerequisite, or its availability changed. Request a fresh preview."}';
    end if;
    if not private.path_student_session(p_student_id, p_session_id) then return '{"status":"access_denied"}'; end if;
    update private.path_revisions set accepted_at = coalesce(accepted_at, clock_timestamp()) where id = selected_revision_id;
    update private.learning_paths set accepted_revision_id = selected_revision_id, updated_at = clock_timestamp()
      where id = path.id;
    return '{"status":"accepted"}';
  end if;

  if p_operation <> 'turn' or turn_body is null or length(turn_body) not between 1 and 2000 or key is null then
    return '{"status":"invalid"}';
  end if;
  select * into prior_turn from private.path_turns t where t.path_id = path.id and t.request_key = key;
  if found then
    if prior_turn.request_input is distinct from p_input then return '{"status":"conflict"}'; end if;
    return prior_turn.request_result;
  end if;
  if selected_revision_id is not null and selected_revision_id is distinct from latest.id
    and selected_revision_id is distinct from path.accepted_revision_id then return '{"status":"conflict"}'; end if;
  if selected_course_id is not null and selected_revision_id is null then return '{"status":"invalid"}'; end if;

  if p_input->>'retryJobId' is not null then
    select r.job_id into retry_id from private.recommendation_requests r
      join public.processing_jobs j on j.id = r.job_id
      join private.path_turns t on t.id = r.turn_id
    where r.path_id = path.id and r.job_id = (p_input->>'retryJobId')::uuid and t.body = turn_body
      and (j.state = 'failed' or (j.state in ('queued', 'running') and j.deadline_at <= clock_timestamp()));
    if not found or selected_course_id is not null then
      return '{"status":"conflict","message":"The preview has changed. Reload it before retrying."}';
    end if;
  end if;

  refresher := turn_body ~* '(refresher|refresh|practi[sc]e (again|foundations)|revisit foundations)';
  -- shortcut: this mock understands the reviewed Data Science focus and a small set of follow-ups.
  select s.slug into goal from public.specialisations s
    where lower(replace(turn_body, '-', ' ')) like '%' || replace(s.slug, '-', ' ') || '%'
    order by length(s.slug) desc, s.slug limit 1;

  if selected_course_id is not null then
    select 'Mock AI: ' || n.reason into reply from private.path_nodes n where n.revision_id = selected_revision_id and n.course_id = selected_course_id;
    if not found then return '{"status":"not_found"}'; end if;
  elsif retry_id is null and selected_revision_id is not null and turn_body ~* '\m(why|explain|reason|what about|how come)\M' then
    select 'Mock AI: ' || n.reason into reply from private.path_nodes n join public.course_versions v on v.id = n.course_version_id
      where n.revision_id = selected_revision_id and strpos(lower(turn_body), lower(v.title)) > 0
      order by n.position limit 1;
    if reply is null then select r.explanation into reply from private.path_revisions r where r.id = selected_revision_id; end if;
  elsif retry_id is null and goal is not null and goal <> 'data-science' then
    reply := 'Mock AI: The reviewed catalogue example covers Data Science. This mock cannot produce a path for that goal.';
  elsif retry_id is not null or goal = 'data-science' or turn_body ~* '(data analys[ie]s|exploratory data)' or
    ((latest.id is not null or path.title = 'Data Science') and
      (refresher or turn_body ~* '(new preview|fresh preview|recommend again|try again|regenerate|update my path|generate a preview)')) then
    perform pg_advisory_xact_lock(hashtextextended(p_student_id::text, 5250202));
    if exists (
      select 1 from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
      where r.path_id = path.id and j.state in ('queued', 'running') and j.deadline_at > clock_timestamp()
    ) or exists (
      select 1 from public.processing_jobs j where j.owner_id = p_student_id and j.kind = 'recommendation'
        and j.request_key = key
    ) then return '{"status":"conflict","message":"A recommendation request is already in progress or used this key."}'; end if;

    evidence := public.read_recommendation_evidence(p_student_id, p_session_id);
    if evidence->>'status' = 'diagnostic_required' then
      outcome := 'diagnostic_required';
      reply := 'Complete the diagnostic to request a personalised preview. You can continue browsing and studying courses.';
    elsif evidence->>'status' <> 'ready' then
      return '{"status":"access_denied"}';
    else
      select id into strict spec_id from public.specialisations where slug = 'data-science';
      context := jsonb_build_object('specialisationId', spec_id,
        'courses', private.path_catalogue(p_student_id, spec_id),
        'evidence', private.path_context_evidence(evidence->'snapshot', p_student_id));
      select * into budget from private.ai_budgets where id = '2c40b937-e77e-4736-8b0c-d36dbf62ea7b'
        and simulated;
      if not found then return '{"status":"unavailable"}'; end if;
      job_id := gen_random_uuid();
      result := jsonb_build_object('status', 'queued', 'jobId', job_id);
    end if;
    path.title := 'Data Science';
  else
    reply := 'Mock AI: Which computer science specialisation would you like to explore? You can try the reviewed Data Science example.';
  end if;

  if job_id is null then result := jsonb_build_object('status', outcome, 'message', reply); end if;
  insert into private.path_turns (path_id, revision_id, role, body, request_key, request_input, request_result)
    values (path.id, selected_revision_id, 'student', turn_body, key, p_input, result) returning id into turn_id;
  update private.learning_paths set title = path.title, updated_at = clock_timestamp() where id = path.id;
  if job_id is null then
    insert into private.path_turns (path_id, revision_id, role, body)
      values (path.id, selected_revision_id, 'assistant', reply);
  else
    admitted_at := clock_timestamp();
    insert into public.processing_jobs (id, owner_id, kind, request_key, target_version_id, ai_budget_id,
      ai_phase, accepted_at, deadline_at, retry_of_job_id)
    values (job_id, p_student_id, 'recommendation', key, path.id, budget.id, budget.phase,
      admitted_at, admitted_at + interval '60 seconds', retry_id);
    insert into private.recommendation_requests (job_id, path_id, turn_id, session_id, queue_message_id,
      expected_latest_id, expected_accepted_id, evidence_snapshot, context, refresher)
    values (job_id, path.id, turn_id, p_session_id,
      pgmq.send('recommendation', jsonb_build_object('job_id', job_id)),
      latest.id, path.accepted_revision_id, evidence->'snapshot', context, refresher);
  end if;
  return result;
end;
$$;

revoke all on function public.operate_path_workspace(uuid, uuid, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.operate_path_workspace(uuid, uuid, text, jsonb) to service_role;

create function public.claim_recommendation_job()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  delivery record;
  request private.recommendation_requests;
  job public.processing_jobs;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('recommendation worker slot', 5250202)) then return null; end if;

  for request in
    select r.* from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
    where j.state in ('queued', 'running') and j.deadline_at <= clock_timestamp()
    order by j.deadline_at limit 20
  loop
    perform public.claim_paid_job(request.job_id);
    perform pgmq.delete('recommendation', request.queue_message_id);
  end loop;

  select r.* into request from private.recommendation_requests r join public.processing_jobs j on j.id = r.job_id
    where j.state = 'running' order by j.accepted_at limit 1;
  if not found then
    select * into delivery from pgmq.read('recommendation', 30, 1);
    if not found then return null; end if;
    select * into request from private.recommendation_requests r where r.queue_message_id = delivery.msg_id
      and r.job_id::text = delivery.message->>'job_id';
    if not found then
      perform pgmq.delete('recommendation', delivery.msg_id);
      return null;
    end if;
  end if;

  select * into job from public.claim_paid_job(request.job_id);
  if job.id is null then
    if exists (select 1 from public.processing_jobs j where j.id = request.job_id and j.state in ('succeeded', 'failed')) then
      perform pgmq.delete('recommendation', request.queue_message_id);
    end if;
    return null;
  end if;
  return jsonb_build_object('id', job.id, 'kind', job.kind, 'execution_token', job.execution_token,
    'claim_expires_at', job.claim_expires_at, 'deadline_at', job.deadline_at,
    'context', request.context, 'refresher', request.refresher);
end;
$$;

create function private.recommendation_request_failure(p_request private.recommendation_requests)
returns text language plpgsql set search_path = '' as $$
declare
  path private.learning_paths;
  latest_id uuid;
  catalogue_matches boolean;
begin
  select * into strict path from private.learning_paths where id = p_request.path_id for update;
  if not private.path_student_session(path.student_id, p_request.session_id) then return 'access_lost'; end if;
  select id into latest_id from private.path_revisions where path_id = path.id order by revision_number desc limit 1;
  if path.deleted_at is not null or path.archived_at is not null
    or path.accepted_revision_id is distinct from p_request.expected_accepted_id
    or latest_id is distinct from p_request.expected_latest_id then return 'stale_draft'; end if;
  catalogue_matches := private.path_catalogue_matches(path.student_id, (p_request.context->>'specialisationId')::uuid,
    p_request.context->'courses');
  if not private.path_student_session(path.student_id, p_request.session_id) then return 'access_lost'; end if;
  if not catalogue_matches then return 'stale_draft'; end if;
  return null;
end;
$$;

create function public.reserve_recommendation_dispatch(
  p_job_id uuid, p_claim_token uuid, p_digest text, p_input integer, p_output integer,
  p_pricing jsonb, p_mode text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  request private.recommendation_requests;
  failure text;
begin
  select * into request from private.recommendation_requests where job_id = p_job_id;
  if not found then return 'claim_expired'; end if;
  if p_mode is distinct from 'simulated' then return 'dispatch_disabled'; end if;
  failure := private.recommendation_request_failure(request);
  if failure is not null then return failure; end if;
  return public.reserve_ai_dispatch(p_job_id, p_claim_token, p_digest, p_input, p_output, p_pricing, p_mode);
end;
$$;

create function public.renew_recommendation_job(p_job_id uuid, p_claim_token uuid)
returns boolean language sql security definer set search_path = '' as $$
  select case when exists (select 1 from private.recommendation_requests where job_id = p_job_id)
    then public.transition_paid_job(p_job_id, p_claim_token, null, null)
    else false end;
$$;

create function public.finish_recommendation_job(p_job_id uuid, p_claim_token uuid, p_outcome jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  request private.recommendation_requests;
  path private.learning_paths;
  failure text;
  message text;
  graph jsonb := p_outcome->'graph';
  revision_id uuid;
  node record;
begin
  select * into request from private.recommendation_requests where job_id = p_job_id;
  if not found then return false; end if;
  -- A stale or revoked request must never publish data or conversation content.
  failure := private.recommendation_request_failure(request);
  select * into strict path from private.learning_paths where id = request.path_id;
  if failure is not null then
    graph := null;
    message := 'The path, course catalogue, or access changed. Request a new preview.';
  else
    failure := p_outcome->>'failure';
    message := p_outcome->>'message';
  end if;
  if failure is null and (graph is null or not exists (
    select 1 from private.ai_calls call join private.ai_budgets budget on budget.id = call.budget_id
      where call.job_id = p_job_id and call.settled_at is not null and budget.simulated
  )) then return false; end if;
  if not public.transition_paid_job(p_job_id, p_claim_token,
    case when failure is null then 'succeeded' else 'failed' end, failure) then return false; end if;

  if failure is null then
    insert into private.path_revisions (path_id, revision_number, prior_revision_id, schema_version,
      specialisation_id, explanation, catalogue_gaps, evidence_refs, evidence_snapshot, catalogue_context)
    values (path.id,
      coalesce((select r.revision_number from private.path_revisions r where r.id = request.expected_latest_id), 0) + 1,
      request.expected_latest_id, (graph->>'schema_version')::integer, (graph->>'specialisation_id')::uuid,
      graph->>'explanation', array(select jsonb_array_elements_text(graph->'catalogue_gaps')),
      array(select jsonb_array_elements_text(graph->'evidence_refs')), request.evidence_snapshot, request.context->'courses')
    returning id into revision_id;

    for node in select * from jsonb_to_recordset(graph->'nodes') as n(
      course_id uuid, course_version_id uuid, position integer, reason text, evidence_refs text[]
    )
    loop
      insert into private.path_nodes (revision_id, course_id, course_version_id, position, reason, evidence_refs, optional_practice)
      values (revision_id, node.course_id, node.course_version_id, node.position, node.reason, node.evidence_refs,
        request.refresher and coalesce(p_outcome->'optionalPracticeCourseIds' ? node.course_id::text, false)
        and exists (
          select 1 from jsonb_array_elements(request.context->'evidence') e
          where e->>'kind' = 'completion' and e->>'courseId' = node.course_id::text
        ));
    end loop;
    insert into private.path_edges (revision_id, from_course_id, to_course_id)
      select revision_id, e.from_course_id, e.to_course_id
      from jsonb_to_recordset(graph->'edges') as e(from_course_id uuid, to_course_id uuid);
    message := graph->>'explanation';
  end if;
  if message is not null and path.deleted_at is null and path.archived_at is null
    and failure is distinct from 'access_lost' then
    insert into private.path_turns (path_id, revision_id, role, body)
      values (path.id, revision_id, 'assistant', message);
    update private.learning_paths set updated_at = clock_timestamp() where id = path.id;
  end if;
  update private.recommendation_requests set outcome_message = message where job_id = p_job_id;
  perform pgmq.delete('recommendation', request.queue_message_id);
  return true;
end;
$$;

revoke all on function public.claim_recommendation_job(),
  public.reserve_recommendation_dispatch(uuid, uuid, text, integer, integer, jsonb, text),
  public.renew_recommendation_job(uuid, uuid),
  public.finish_recommendation_job(uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.claim_recommendation_job(),
  public.reserve_recommendation_dispatch(uuid, uuid, text, integer, integer, jsonb, text),
  public.renew_recommendation_job(uuid, uuid),
  public.finish_recommendation_job(uuid, uuid, jsonb)
  to service_role;
revoke all on function private.path_student_session(uuid, uuid), private.path_catalogue(uuid, uuid, uuid[]),
  private.path_catalogue_matches(uuid, uuid, jsonb, uuid[]), private.path_context_evidence(jsonb, uuid),
  private.path_revision_graph(uuid), private.path_revision_view(uuid, uuid), private.path_feedback_released(uuid, uuid),
  private.path_job_outcome(public.processing_jobs, text), private.recommendation_request_failure(private.recommendation_requests)
  from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
