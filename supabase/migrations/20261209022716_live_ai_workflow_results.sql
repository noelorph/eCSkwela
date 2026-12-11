alter table private.path_revisions add column dispatch_mode text not null default 'simulated'
  check (dispatch_mode in ('simulated', 'live'));

create function private.has_settled_workflow_call(p_job public.processing_jobs)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from private.ai_calls c join private.ai_budgets b on b.id = c.budget_id
    where c.job_id = p_job.id and c.budget_id = p_job.ai_budget_id and c.phase = p_job.ai_phase
      and c.settled_at is not null and (
        b.simulated or (
          c.actual_input_tokens is not null and c.actual_output_tokens is not null
          and c.actual_cached_input_tokens is not null and c.actual_cache_write_tokens is not null
          and exists (select 1 from private.ai_live_permits where consumed_job_id = c.job_id)
        )
      )
  )
$$;

revoke all on function private.has_settled_workflow_call(public.processing_jobs)
  from public, anon, authenticated, service_role;


create or replace function public.finish_course_generation(
  p_job_id uuid, p_token uuid, p_failure text default null, p_changes jsonb default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  job public.processing_jobs;
  request private.course_generation_requests;
  draft public.course_versions;
  assessment public.assessment_versions;
  new_assessment_id uuid;
  failure text := p_failure;
  course_changes jsonb;
  invalid_citations boolean;
begin
  select * into request from private.course_generation_requests where job_id = p_job_id;
  if not found then return false; end if;
  if exists (select 1 from public.processing_jobs where id = p_job_id and state in ('succeeded', 'failed')) then
    perform pgmq.delete('course_generation', request.message_id);
    return true;
  end if;

  if failure is null then
    perform pg_advisory_xact_lock(5250201);
    job := private.require_course_generation_claim(p_job_id, p_token);
    if job.id is null then return false; end if;
    failure := private.course_generation_guard(job, request.review);
  end if;

  if failure is not null then
    if not public.transition_paid_job(p_job_id, p_token, 'failed', failure) then return false; end if;
  else
    -- Hold the canonical claim while applying the result and rollback if it expires during the write.
    select * into job from public.processing_jobs where id = p_job_id for update;
    if job.state <> 'running' or job.execution_token is distinct from p_token
      or job.claim_expires_at <= clock_timestamp() or job.deadline_at <= clock_timestamp() then return false; end if;
    if not private.has_settled_workflow_call(job) then
      raise exception 'A matching settled dispatch is required' using errcode = '23514';
    end if;
    select * into strict draft from public.course_versions where id = job.live_target_version_id for update;
    course_changes := jsonb_build_object('lessons', p_changes -> 'course' -> 'lessons',
      'title', case when private.nonblank_learning_text(draft.title) is null
        then p_changes -> 'course' ->> 'title' else draft.title end,
      'summary', case when private.nonblank_learning_text(draft.summary) is null
        then p_changes -> 'course' ->> 'summary' else draft.summary end
    );
    draft := private.write_course_draft(draft, job.input_draft_revision, course_changes);
    insert into public.assessments (purpose, course_id, author_id)
      values ('course', draft.course_id, job.owner_id) returning id into new_assessment_id;
    insert into public.assessment_versions (assessment_id, purpose, version_number, course_version_id, course_id)
      values (new_assessment_id, 'course', 1, draft.id, draft.course_id) returning * into assessment;
    assessment := private.write_assessment_draft(assessment, assessment.draft_revision,
      jsonb_build_object('title', p_changes -> 'assessment' -> 'title', 'questions', p_changes -> 'assessment' -> 'questions'));
    if not private.has_complete_course_content(draft) or not private.has_complete_assessment_content(assessment)
      or exists (select 1 from public.lessons where course_version_id = draft.id and required_for_completion is not null)
      or (select array_agg(distinct q.type order by q.type) from public.questions q
        where q.assessment_version_id = assessment.id) is distinct from request.types
      or exists (select 1 from public.questions q
        where q.assessment_version_id = assessment.id and (
          not exists (select 1 from private.answer_keys k where k.question_id = q.id
            and private.nonblank_learning_text(k.explanation) is not null)
          or not exists (select 1 from public.question_lesson_refs m where m.question_id = q.id)
          or not exists (select 1 from public.question_topics t where t.question_id = q.id)
        ))
    then raise exception 'Generated content is incomplete' using errcode = '23514'; end if;

    insert into private.course_generation_citations(job_id, version_id, run_id, review_revision, entity_kind, entity_id, reference)
    select job.id, draft.id, (request.review ->> 'id')::uuid, (request.review ->> 'review_revision')::integer,
      entity.kind, (entity.item ->> 'id')::uuid, ref.value
    from (
      select 'lesson' as kind, value as item from jsonb_array_elements(p_changes -> 'course' -> 'lessons')
      union all
      select 'question', value from jsonb_array_elements(p_changes -> 'assessment' -> 'questions')
    ) entity cross join lateral jsonb_array_elements_text(entity.item -> 'source_refs') ref(value);
    with allowed_references as (
      select segment.value ->> 'id' as reference
      from jsonb_array_elements(request.review -> 'segments') segment(value)
      where segment.value ->> 'method' in ('native', 'ocr')
        and private.nonblank_learning_text(coalesce(
          request.review -> 'corrected_text' ->> (segment.value ->> 'id'), segment.value ->> 'text'
        )) is not null
      union all
      select (addition.value ->> 'segment_id') || '/' || (addition.value ->> 'id')
      from jsonb_array_elements(request.review -> 'additions') addition(value)
      where private.nonblank_learning_text(addition.value ->> 'text') is not null
    ), generated_entities as (
      select 'lesson' as kind, l.id from public.lessons l where l.course_version_id = draft.id
      union all
      select 'question', q.id from public.questions q where q.assessment_version_id = assessment.id
    ), stored_citations as (
      select entity_kind, entity_id, reference from private.course_generation_citations where job_id = job.id
    )
    select exists (
      select from stored_citations c where not exists (select from allowed_references a where a.reference = c.reference)
    ) or exists (
      select kind, id from generated_entities except select entity_kind, entity_id from stored_citations
    ) into invalid_citations;
    if invalid_citations then
      raise exception 'Generated content requires exact confirmed source citations' using errcode = '23514';
    end if;
    insert into public.lesson_source_refs (lesson_id, course_version_id, source_segment_id, source_review_revision)
    select c.entity_id, draft.id, s.id, c.review_revision
      from private.course_generation_citations c join public.source_segments s
        on s.id::text = c.reference and s.extraction_run_id = c.run_id
      where c.job_id = job.id and c.entity_kind = 'lesson'
      and not exists (select 1 from public.lesson_source_refs r
        where r.lesson_id = c.entity_id and r.source_segment_id = s.id);

    if not public.transition_paid_job(p_job_id, p_token, 'succeeded', null) then
      raise exception 'Generation claim expired before commit' using errcode = 'PT409';
    end if;
  end if;

  perform pgmq.delete('course_generation', request.message_id);
  return true;
end;
$$;

create or replace function public.finish_recommendation_job(p_job_id uuid, p_claim_token uuid, p_outcome jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  request private.recommendation_requests;
  path private.learning_paths;
  job public.processing_jobs;
  mode text;
  evidence jsonb;
  failure text;
  message text;
  graph jsonb := p_outcome->'graph';
  revision_id uuid;
  node record;
begin
  select * into request from private.recommendation_requests where job_id = p_job_id;
  if not found then return false; end if;
  select * into job from public.processing_jobs
    where id = p_job_id and kind = 'recommendation' and target_version_id = request.path_id
      and state = 'running' and execution_token = p_claim_token;
  if not found then return false; end if;
  mode := private.processing_job_dispatch_mode(job.ai_budget_id);
  -- A stale or revoked request must never publish data or conversation content.
  failure := private.recommendation_request_failure(request);
  if failure is null and mode = 'live' and graph is not null then
    evidence := public.read_recommendation_evidence(job.owner_id, request.session_id);
    if evidence->>'status' is distinct from 'ready' then
      failure := 'access_lost';
    elsif evidence->'snapshot'->'entries' is distinct from request.evidence_snapshot->'entries'
      or private.path_context_evidence(evidence->'snapshot', job.owner_id) is distinct from request.context->'evidence'
    then
      failure := 'stale_draft';
    end if;
  end if;
  select * into strict path from private.learning_paths where id = request.path_id;
  if failure is not null then
    graph := null;
    message := 'The path, course catalogue, or access changed. Request a new preview.';
  else
    failure := p_outcome->>'failure';
    message := p_outcome->>'message';
  end if;
  if failure is null and (graph is null or not private.has_settled_workflow_call(job))
    then return false; end if;
  if not public.transition_paid_job(p_job_id, p_claim_token,
    case when failure is null then 'succeeded' else 'failed' end, failure) then return false; end if;

  if failure is null then
    insert into private.path_revisions (path_id, revision_number, prior_revision_id, schema_version,
      specialisation_id, explanation, catalogue_gaps, evidence_refs, evidence_snapshot, catalogue_context, dispatch_mode)
    values (path.id,
      coalesce((select r.revision_number from private.path_revisions r where r.id = request.expected_latest_id), 0) + 1,
      request.expected_latest_id, (graph->>'schema_version')::integer, (graph->>'specialisation_id')::uuid,
      graph->>'explanation', array(select jsonb_array_elements_text(graph->'catalogue_gaps')),
      array(select jsonb_array_elements_text(graph->'evidence_refs')), request.evidence_snapshot, request.context->'courses', mode)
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

create or replace function private.course_generation_summary(p_job public.processing_jobs)
returns jsonb language sql stable strict set search_path = '' as $$
  select jsonb_build_object('id', p_job.id, 'state', p_job.state, 'failure_code', p_job.failure_code,
    'dispatch_mode', private.processing_job_dispatch_mode(p_job.ai_budget_id));
$$;

create or replace function private.path_revision_view(p_revision_id uuid, p_student_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p_revision_id, 'explanation', graph->'explanation', 'catalogueGaps', graph->'catalogue_gaps',
    'dispatchMode', (select dispatch_mode from private.path_revisions where id = p_revision_id),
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

create or replace function private.path_job_outcome(p_job public.processing_jobs, p_message text)
returns jsonb language sql volatile set search_path = '' as $$
  select (case
    when p_job.state = 'succeeded' then jsonb_strip_nulls(jsonb_build_object('status', 'succeeded', 'message', p_message))
    when (p_job.deadline_at <= clock_timestamp() and p_job.state in ('queued', 'running')) or p_job.failure_code = 'timed_out'
      then '{"status":"failed","message":"The preview timed out. Send a new request to retry."}'::jsonb
    when p_job.state = 'failed' then jsonb_build_object('status', 'failed', 'message', coalesce(p_message,
      'The preview could not be prepared. Send a new request to retry.'))
    else '{"status":"pending"}'::jsonb end)
    || case when private.processing_job_dispatch_mode(p_job.ai_budget_id) = 'live'
      then '{"dispatchMode":"live"}'::jsonb else '{}'::jsonb end;
$$;
