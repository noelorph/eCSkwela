-- Run inside the isolated migration test database. All fixture writes roll back.
begin;
do $$
#variable_conflict use_variable
declare
  student uuid := gen_random_uuid();
  other_student uuid := gen_random_uuid();
  session_id uuid := gen_random_uuid();
  other_session uuid := gen_random_uuid();
  request_key uuid := gen_random_uuid();
  create_args jsonb := jsonb_build_object('requestKey', request_key);
  path_id uuid;
  turn_args jsonb;
  result jsonb;
  claim jsonb;
  graph jsonb;
  revision_id uuid;
  replacement_id uuid;
  job_id uuid;
  expired_job_id uuid;
  old_claim_token uuid;
  assessment_id uuid;
  assessment_version_id uuid := gen_random_uuid();
  assessment_version_number integer;
  spec_id uuid;
  course_id uuid := gen_random_uuid();
  old_version uuid := gen_random_uuid();
  new_version uuid := gen_random_uuid();
  unavailable_course uuid := gen_random_uuid();
  unavailable_version uuid := gen_random_uuid();
  attempt_id uuid := gen_random_uuid();
  topic_id uuid := gen_random_uuid();
  pricing jsonb := '{"model":"gpt-6-luna","version":"fixture","inputUsdPerMillion":"0.10","outputUsdPerMillion":"0.50"}';
begin
  insert into auth.users (id, email, email_confirmed_at)
  values (student, student || '@example.invalid', now()), (other_student, other_student || '@example.invalid', now());
  insert into auth.sessions (id, user_id) values (session_id, student), (other_session, other_student);
  insert into public.profiles (id, full_name) values (student, 'Path fixture'), (other_student, 'Other fixture')
    on conflict (id) do nothing;
  insert into private.account_access (profile_id, role, approval_status, account_status)
  values (student, 'student', 'approved', 'active'), (other_student, 'student', 'approved', 'active')
  on conflict (profile_id) do update set role = 'student', approval_status = 'approved', account_status = 'active';

  result := public.operate_path_workspace(student, session_id, 'create', create_args);
  assert result->>'status' = 'created';
  path_id := (result->>'pathId')::uuid;
  assert public.operate_path_workspace(student, session_id, 'create', create_args) = result;
  result := public.operate_path_workspace(other_student, other_session, 'read', jsonb_build_object('pathId', path_id));
  assert result->>'status' = 'not_found';
  result := public.operate_path_workspace(student, other_session, 'read', jsonb_build_object('pathId', path_id));
  assert result->>'status' = 'access_denied';

  turn_args := jsonb_build_object('pathId', path_id, 'requestKey', gen_random_uuid(),
    'text', 'Help me decide', 'displayedRevisionId', null, 'courseId', null);
  result := public.operate_path_workspace(student, session_id, 'turn', turn_args);
  assert result->>'status' = 'answered';
  assert public.operate_path_workspace(student, session_id, 'turn', turn_args) = result;
  assert public.operate_path_workspace(student, session_id, 'turn', turn_args || '{"text":"different"}')
    ->>'status' = 'conflict';
  result := public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id));
  assert jsonb_array_length(result->'value'->'turns') = 2;
  result := public.operate_path_workspace(student, session_id, 'index', '{}');
  assert result->'value'->'saved' = '[]';
  assert result->'value'->'latestPreview'->>'id' = path_id::text;

  turn_args := turn_args || jsonb_build_object('requestKey', gen_random_uuid(), 'text', 'Data Science');
  assert public.operate_path_workspace(student, session_id, 'turn', turn_args)->>'status' = 'diagnostic_required';
  result := public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id));
  assert result->'value'->>'diagnosticRequired' = 'true';
  select id into assessment_id from public.assessments where purpose = 'diagnostic';
  if assessment_id is null then
    insert into public.assessments (purpose, author_id) values ('diagnostic', student) returning id into assessment_id;
  end if;
  select coalesce(max(v.version_number), 0) + 1 into assessment_version_number
    from public.assessment_versions v where v.assessment_id = assessment_id;
  insert into public.assessment_versions
    (id, assessment_id, purpose, version_number, title, reviewed_revision, reviewed_by, reviewed_at,
      published_by, published_at, policy)
  values (assessment_version_id, assessment_id, 'diagnostic', assessment_version_number, 'Path fixture',
    1, student, now(), student, now(), '{"feedback":"never"}');
  insert into public.assessment_attempts
    (id, student_id, assessment_version_id, purpose, attempt_number, submitted_at, correct_count, question_count)
  values (attempt_id, student, assessment_version_id, 'diagnostic', 1, now(), 0, 3);
  insert into public.topics (id, slug, name) values (topic_id, topic_id::text, 'Hidden feedback topic');
  insert into public.attempt_topic_results (attempt_id, topic_id, correct_count, question_count)
    values (attempt_id, topic_id, 0, 3);
  select id into strict spec_id from public.specialisations where slug = 'data-science';
  insert into public.courses (id, professor_id) values (course_id, student);
  insert into public.course_versions
    (id, course_id, version_number, title, reviewed_revision, reviewed_by, reviewed_at, published_by, published_at)
  values (old_version, course_id, 1, 'Path fixture course', 1, student, now(), student, now()),
    (new_version, course_id, 2, 'Path fixture course v2', 1, student, now(), student, now());
  update public.courses set availability = 'published', current_published_version_id = old_version where id = course_id;
  insert into public.course_specialisations values (course_id, spec_id);
  turn_args := turn_args || jsonb_build_object('requestKey', gen_random_uuid());
  result := public.operate_path_workspace(student, session_id, 'turn', turn_args);
  assert result->>'status' = 'queued';
  assert public.operate_path_workspace(student, session_id, 'turn', turn_args) = result;
  job_id := (result->>'jobId')::uuid;
  claim := public.claim_recommendation_job();
  assert (claim->>'id')::uuid = job_id;
  assert claim->'context'->'evidence' @> '[{"kind":"diagnostic","topics":[]}]';
  assert position(attempt_id::text in claim::text) = 0;
  assert public.claim_recommendation_job() is null;
  graph := jsonb_build_object('schema_version', 1, 'specialisation_id', spec_id,
    'explanation', 'Mock AI: Follow the reviewed sequence.', 'catalogue_gaps', '[]'::jsonb,
    'evidence_refs', '["e1"]'::jsonb, 'edges', '[]'::jsonb, 'nodes', jsonb_build_array(jsonb_build_object(
      'course_id', course_id, 'course_version_id', old_version, 'position', 1,
      'reason', 'Learn the foundation.', 'evidence_refs', '["e1"]'::jsonb
    )));
  assert not public.finish_recommendation_job(job_id, gen_random_uuid(), jsonb_build_object('graph', graph));
  assert not public.finish_recommendation_job(job_id, (claim->>'execution_token')::uuid,
    jsonb_build_object('graph', graph, 'optionalPracticeCourseIds', '[]'::jsonb));
  assert public.renew_recommendation_job(job_id, (claim->>'execution_token')::uuid);
  assert public.reserve_recommendation_dispatch(job_id, (claim->>'execution_token')::uuid, repeat('a', 64),
    100, 100, pricing, 'simulated') = 'granted';
  perform public.settle_ai_dispatch(job_id, 100, 40);
  assert public.finish_recommendation_job(job_id, (claim->>'execution_token')::uuid,
    jsonb_build_object('graph', graph, 'optionalPracticeCourseIds', '[]'::jsonb));
  result := public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id));
  revision_id := (result->'value'->'latest'->>'id')::uuid;
  assert private.path_revision_graph(revision_id) = graph;
  assert result->'value'->'accepted' = 'null';
  assert result->'value'->'latest'->'courses'->0->>'courseVersionId' = old_version::text;
  assert position(attempt_id::text in result::text) = 0;
  result := public.operate_path_workspace(student, session_id, 'accept',
    jsonb_build_object('pathId', path_id, 'revisionId', revision_id, 'expectedAcceptedRevisionId', null));
  assert result->>'status' = 'accepted';

  result := public.operate_path_workspace(student, session_id, 'turn',
    turn_args || jsonb_build_object('requestKey', gen_random_uuid(),
      'text', 'Why does this Data Science path start here?', 'displayedRevisionId', revision_id));
  assert result->>'status' = 'answered';
  assert result->>'message' like 'Mock AI:%';
  assert public.claim_recommendation_job() is null;

  -- A subsequent preview must stay separate, and a new course version makes it stale.
  turn_args := turn_args || jsonb_build_object('requestKey', gen_random_uuid(), 'text', 'Request a fresh preview');
  result := public.operate_path_workspace(student, session_id, 'turn', turn_args);
  claim := public.claim_recommendation_job();
  job_id := (result->>'jobId')::uuid;
  assert public.reserve_recommendation_dispatch(job_id, (claim->>'execution_token')::uuid, repeat('b', 64),
    100, 100, pricing, 'simulated') = 'granted';
  perform public.settle_ai_dispatch(job_id, 100, 40);
  assert public.finish_recommendation_job(job_id, (claim->>'execution_token')::uuid,
    jsonb_build_object('graph', graph, 'optionalPracticeCourseIds', '[]'::jsonb));
  update public.courses set current_published_version_id = new_version where id = course_id;
  result := public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id));
  assert result->'value'->'accepted'->>'id' = revision_id::text;
  replacement_id := (result->'value'->'latest'->>'id')::uuid;
  assert replacement_id <> revision_id;
  result := public.operate_path_workspace(student, session_id, 'accept',
    jsonb_build_object('pathId', path_id, 'revisionId', result->'value'->'latest'->>'id',
      'expectedAcceptedRevisionId', revision_id));
  assert result->>'status' = 'stale';

  insert into public.courses (id, professor_id) values (unavailable_course, student);
  insert into public.course_versions
    (id, course_id, version_number, title, reviewed_revision, reviewed_by, reviewed_at, published_by, published_at)
  values (unavailable_version, unavailable_course, 1, 'Hidden prerequisite title', 1, student, now(), student, now());
  update public.courses set current_published_version_id = unavailable_version, availability = 'unpublished',
    moderated_by = student, moderated_at = now(), moderation_reason = 'Fixture' where id = unavailable_course;
  insert into public.course_prerequisites values (new_version, course_id, unavailable_course);
  result := public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id));
  assert result->'value'->'accepted'->'courses'->0->'prerequisites'->0->>'title' = 'Unavailable prerequisite';
  assert position('Hidden prerequisite title' in result::text) = 0;

  -- An existing pin restores that revision's applicability without changing learning records.
  insert into public.enrollments (student_id, course_id, course_version_id)
    values (student, course_id, old_version);
  result := public.operate_path_workspace(student, session_id, 'accept',
    jsonb_build_object('pathId', path_id, 'revisionId', replacement_id,
      'expectedAcceptedRevisionId', revision_id));
  assert result->>'status' = 'accepted';
  result := public.operate_path_workspace(student, session_id, 'accept',
    jsonb_build_object('pathId', path_id, 'revisionId', revision_id, 'expectedAcceptedRevisionId', null));
  assert result->>'status' = 'conflict';

  turn_args := turn_args || jsonb_build_object('requestKey', gen_random_uuid());
  result := public.operate_path_workspace(student, session_id, 'turn', turn_args);
  job_id := (result->>'jobId')::uuid;
  claim := public.claim_recommendation_job();
  expired_job_id := job_id;
  old_claim_token := (claim->>'execution_token')::uuid;
  update public.processing_jobs j set claim_expires_at = clock_timestamp() - interval '1 second',
    execution_started_at = clock_timestamp() - interval '10 seconds' where j.id = expired_job_id;
  claim := public.claim_recommendation_job();
  assert (claim->>'id')::uuid = expired_job_id;
  assert (claim->>'execution_token')::uuid <> old_claim_token;
  assert not public.renew_recommendation_job(expired_job_id, old_claim_token);

  update public.processing_jobs j set accepted_at = statement_timestamp() - interval '61 seconds',
    deadline_at = statement_timestamp() - interval '1 second',
    claim_expires_at = statement_timestamp() - interval '1 second',
    execution_started_at = statement_timestamp() - interval '2 seconds' where j.id = expired_job_id;
  assert public.operate_path_workspace(student, session_id, 'job',
    jsonb_build_object('pathId', path_id, 'jobId', expired_job_id))->>'status' = 'failed';
  assert public.claim_recommendation_job() is null;
  assert exists (select 1 from public.processing_jobs j where j.id = expired_job_id and j.failure_code = 'timed_out');
  result := public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id));
  assert result->'value'->'latestJob' @> jsonb_build_object(
    'jobId', expired_job_id, 'status', 'failed', 'requestText', turn_args->>'text');
  assert result->'value'->>'diagnosticRequired' = 'false';
  assert public.operate_path_workspace(student, session_id, 'turn', turn_args ||
    jsonb_build_object('requestKey', gen_random_uuid(), 'text', 'Help me decide'))->>'status' = 'answered';
  result := public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id));
  assert result->'value'->'latestJob'->>'requestText' = turn_args->>'text';
  assert public.operate_path_workspace(student, session_id, 'turn', turn_args ||
    jsonb_build_object('requestKey', gen_random_uuid(), 'text', 'Different request', 'retryJobId', expired_job_id))
    ->>'status' = 'conflict';
  assert public.operate_path_workspace(student, session_id, 'turn', turn_args)->>'jobId' = expired_job_id::text;

  turn_args := turn_args || jsonb_build_object('requestKey', gen_random_uuid(), 'retryJobId', expired_job_id);
  result := public.operate_path_workspace(student, session_id, 'turn', turn_args);
  job_id := (result->>'jobId')::uuid;
  claim := public.claim_recommendation_job();
  assert exists (select 1 from public.processing_jobs j where j.id = job_id and j.retry_of_job_id = expired_job_id);
  assert claim->'context'->'courses' @> jsonb_build_array(jsonb_build_object('courseId', course_id,
    'courseVersionId', old_version));


  result := public.operate_path_workspace(student, session_id, 'delete', jsonb_build_object('pathId', path_id));
  assert result->>'status' = 'deleted';
  assert public.reserve_recommendation_dispatch(job_id, (claim->>'execution_token')::uuid, repeat('c', 64),
    100, 100, pricing, 'simulated') = 'stale_draft';
  assert public.finish_recommendation_job(job_id, (claim->>'execution_token')::uuid,
    jsonb_build_object('graph', graph, 'optionalPracticeCourseIds', '[]'::jsonb));
  assert exists (select 1 from public.enrollments e where e.student_id = student and e.course_version_id = old_version);

  assert public.operate_path_workspace(student, session_id, 'read', jsonb_build_object('pathId', path_id))
    ->>'status' = 'not_found';
  assert exists (select 1 from public.assessment_attempts a where a.id = attempt_id and a.correct_count = 0);
  assert not has_function_privilege('authenticated', 'public.operate_path_workspace(uuid,uuid,text,jsonb)', 'execute');
end;
$$;
rollback;
