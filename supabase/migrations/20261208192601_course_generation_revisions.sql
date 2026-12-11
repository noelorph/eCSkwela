alter table private.course_generation_turns add column revision_reply jsonb;

create table private.course_generation_proposals (
  id uuid primary key,
  version_id uuid not null,
  turn_key uuid not null,
  actor_id uuid not null references public.profiles(id),
  payload jsonb not null,
  target jsonb generated always as (payload -> 'target') stored,
  status text not null default 'pending' check (status in ('pending', 'dismissed', 'superseded', 'saved')),
  foreign key (version_id, turn_key) references private.course_generation_turns(version_id, request_key) on delete cascade,
  unique (version_id, turn_key)
);
create unique index course_generation_one_pending on private.course_generation_proposals(version_id, target)
  where status = 'pending';

create table private.course_generation_revision_requests (
  version_id uuid not null references private.course_generation_preferences(version_id) on delete cascade,
  request_key uuid not null,
  fingerprint text not null,
  outcome text not null check (outcome in ('send', 'apply', 'dismissed', 'refreshed')),
  proposal_id uuid references private.course_generation_proposals(id) on delete cascade,
  primary key (version_id, request_key)
);
create index course_generation_revision_request_proposal on private.course_generation_revision_requests(proposal_id);

alter table private.course_generation_proposals enable row level security;
alter table private.course_generation_revision_requests enable row level security;
revoke all on private.course_generation_proposals, private.course_generation_revision_requests
  from public, anon, authenticated, service_role;

create function private.course_revision_target_fields(p_version uuid, p_target jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if p_target ->> 'kind' = 'lesson' then
    return (
      select jsonb_build_object('title', l.title, 'body_markdown', l.body_markdown)
      from public.lessons l where l.id = (p_target ->> 'lessonId')::uuid and l.course_version_id = p_version
    );
  elsif p_target ->> 'kind' = 'question' then
    return (
      select jsonb_build_object('prompt', q.prompt, 'explanation', k.explanation,
        'correct_option_id', k.correct_option_id, 'options', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.position)
          from public.question_options o where o.question_id = q.id
        ), '[]'::jsonb))
      from public.questions q join public.assessment_versions a on a.id = q.assessment_version_id
      left join private.answer_keys k on k.question_id = q.id
      where q.id = (p_target ->> 'questionId')::uuid and a.id = (p_target ->> 'assessmentId')::uuid
        and a.course_version_id = p_version and a.published_at is null
    );
  end if;
  return null;
end;
$$;

create function private.course_revision_target_basis(p_version public.course_versions, p_target jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select case when private.course_revision_target_fields(p_version.id, p_target) is not null then
    jsonb_build_object('draftRevision', p_version.draft_revision, 'assessmentRevision', (
      select a.draft_revision from public.assessment_versions a
      where a.id = (p_target ->> 'assessmentId')::uuid and a.course_version_id = p_version.id
    )) end;
$$;

create function private.course_revision_proposal_json(p_draft public.course_versions, p_proposal private.course_generation_proposals)
returns jsonb language sql stable set search_path = '' as $$
  select p_proposal.payload || jsonb_build_object('status', case
    when p_proposal.status = 'pending' and private.course_revision_target_basis(p_draft, p_proposal.target)
      is distinct from jsonb_build_object('draftRevision', p_proposal.payload -> 'draftRevision',
        'assessmentRevision', p_proposal.payload -> 'assessmentRevision')
    then 'stale' else p_proposal.status end);
$$;

create function private.course_revision_candidates(p_version uuid)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce((
      select jsonb_agg(items.item) from (
        select jsonb_build_object('target', jsonb_build_object('kind', 'lesson', 'lessonId', l.id), 'label', coalesce(l.title, ''),
          'position', l.position, 'type', null) as item
        from public.lessons l where l.course_version_id = p_version and exists (
          select from private.course_generation_citations c where c.version_id = p_version
            and c.entity_kind = 'lesson' and c.entity_id = l.id
        )
        union all
        select jsonb_build_object('target', jsonb_build_object('kind', 'question', 'assessmentId', a.id, 'questionId', q.id),
          'label', coalesce(q.prompt, ''), 'position', q.position, 'type', q.type)
        from public.questions q join public.assessment_versions a on a.id = q.assessment_version_id
        where a.course_version_id = p_version and a.published_at is null and exists (
          select from private.course_generation_citations c where c.version_id = p_version
            and c.entity_kind = 'question' and c.entity_id = q.id
        )
      ) items
    ), '[]'::jsonb);
$$;

create function private.course_revision_chat_snapshot(p_draft public.course_versions)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'revision', coalesce((select revision from private.course_generation_preferences where version_id = p_draft.id), 0),
    'types', coalesce((select to_jsonb(types) from private.course_generation_preferences where version_id = p_draft.id), '[]'::jsonb),
    'turns', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.request_key, 'message', t.message, 'reply', t.reply) ||
        case when t.revision_reply is null then '{}'::jsonb else
          jsonb_build_object('revisionReply', t.revision_reply || jsonb_build_object('proposal',
            case when p.id is not null then private.course_revision_proposal_json(p_draft, p) end))
        end order by t.revision)
      from private.course_generation_turns t
      left join private.course_generation_proposals p on p.version_id = t.version_id and p.turn_key = t.request_key
      where t.version_id = p_draft.id
    ), '[]'::jsonb),
    'generatedTargets', (select coalesce(jsonb_agg(item -> 'target'), '[]'::jsonb)
      from jsonb_array_elements(private.course_revision_candidates(p_draft.id)) item)
  );
$$;

create function private.read_course_revision_chat(p_version uuid, p_request uuid, p_revision integer, p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions := private.lock_course_draft(p_version);
begin
  if draft.format <> 'text' or draft.published_at is not null then raise insufficient_privilege; end if;
  if p_request is null then return private.course_revision_chat_snapshot(draft); end if;
  if exists (select 1 from public.processing_jobs j where j.live_target_version_id = draft.id
      and j.kind = 'course_draft' and j.state = 'succeeded') then
    -- The initial chooser may only replay a pre-generation turn after generation.
    if not exists (select 1 from private.course_generation_turns t where t.version_id = draft.id
        and t.request_key = p_request and t.message = p_message and t.revision_reply is null) then
      raise sqlstate 'PT409';
    end if;
    return private.course_revision_chat_snapshot(draft);
  end if;
  perform private.course_generation_chat(p_version, p_request, p_revision, p_message);
  return private.course_revision_chat_snapshot(draft);
end;
$$;

create or replace function public.course_generation_chat(
  p_version_id uuid, p_request_key uuid default null, p_revision integer default null, p_message text default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.read_course_revision_chat($1, $2, $3, $4);
$$;
revoke all on function private.course_generation_chat(uuid,uuid,integer,text) from authenticated;

create function private.course_revision_context(p_draft public.course_versions, p_target jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  target_id uuid := coalesce(p_target ->> 'lessonId', p_target ->> 'questionId')::uuid;
  basis jsonb := private.course_revision_target_basis(p_draft, p_target);
  citations jsonb;
  pending_proposal jsonb;
begin
  if p_target is not null and basis is null then raise sqlstate 'PT409'; end if;

  select jsonb_build_object('review', r.review, 'references', jsonb_agg(c.reference order by c.reference),
    'runId', c.run_id, 'reviewRevision', c.review_revision,
    'originalFileId', case when private.authorized_source_file(j.source_file_id, null) is not null and exists (
      select 1 from public.source_files f join storage.objects o on o.bucket_id = f.bucket_id and o.name = f.object_key
      where f.id = j.source_file_id
    ) then j.source_file_id end)
  into citations
  from private.course_generation_citations c
  join private.course_generation_requests r on r.job_id = c.job_id
  join public.processing_jobs j on j.id = r.job_id and j.live_target_version_id = c.version_id
    and j.kind = 'course_draft' and j.state = 'succeeded'
    and j.source_file_id = (r.review ->> 'source_file_id')::uuid
  where c.version_id = p_draft.id and c.entity_kind = p_target ->> 'kind' and c.entity_id = target_id
    and c.run_id = (r.review ->> 'id')::uuid and c.review_revision = (r.review ->> 'confirmed_revision')::integer
  group by c.job_id, c.run_id, c.review_revision, r.review, j.source_file_id
  limit 1;

  select private.course_revision_proposal_json(p_draft, p) into pending_proposal
  from private.course_generation_proposals p
  where p.version_id = p_draft.id and p.target = p_target and p.status = 'pending';

  return jsonb_build_object('basis', basis, 'fields', private.course_revision_target_fields(p_draft.id, p_target),
    'citations', citations, 'pending', pending_proposal, 'lastTarget', (
      select t.revision_reply -> 'target' from private.course_generation_turns t
        where t.version_id = p_draft.id and jsonb_typeof(t.revision_reply -> 'target') = 'object'
        order by t.revision desc limit 1
    ),
    'targets', case when p_target is null then private.course_revision_candidates(p_draft.id) else '[]'::jsonb end);
end;
$$;

-- Only the application service may submit claims verified by the user-scoped Auth client
-- or produce assistant payloads. Existing policies recheck current access under the draft lock.
create function public.course_revision_operation(p_version uuid, p_claims jsonb, p_operation jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions;
  actor uuid;
  operation text := p_operation ->> 'kind';
  target jsonb := nullif(p_operation -> 'target', 'null'::jsonb);
  request_id uuid := (p_operation ->> 'requestKey')::uuid;
  fingerprint text := p_operation ->> 'fingerprint';
  prior private.course_generation_revision_requests;
  proposal private.course_generation_proposals;
  new_proposal jsonb := nullif(p_operation -> 'proposal', 'null'::jsonb);
  reply jsonb;
  turn_revision integer;
  outcome text;
begin
  perform set_config('request.jwt.claims', p_claims::text, true);
  actor := private.require_phase_02_role('professor');
  draft := private.lock_course_draft(p_version);
  if draft.format <> 'text' or draft.published_at is not null then raise insufficient_privilege; end if;

  if operation = 'context' then return private.course_revision_context(draft, target); end if;

  select * into prior from private.course_generation_revision_requests r
    where r.version_id = draft.id and r.request_key = request_id;
  if found then
    if prior.fingerprint <> fingerprint then raise sqlstate 'PT409'; end if;
    if prior.proposal_id is not null then
      select * into strict proposal from private.course_generation_proposals where id = prior.proposal_id;
      if prior.outcome = 'apply' and private.course_revision_proposal_json(draft, proposal) ->> 'status' <> 'pending' then
        raise sqlstate 'PT409';
      end if;
    end if;
    return jsonb_build_object('outcome', prior.outcome, 'chat', private.course_revision_chat_snapshot(draft),
      'proposal', case when proposal.id is not null then private.course_revision_proposal_json(draft, proposal) end);
  end if;
  if operation = 'replay' then return null; end if;

  if not exists (select 1 from public.processing_jobs j where j.live_target_version_id = draft.id
    and j.kind = 'course_draft' and j.state = 'succeeded') then raise sqlstate 'PT409'; end if;

  if operation = 'send' then
    select revision into turn_revision from private.course_generation_preferences p where p.version_id = draft.id;
    if turn_revision is distinct from (p_operation ->> 'revision')::integer then raise sqlstate 'PT409'; end if;
    if target is not null and private.course_revision_target_basis(draft, target)
        is distinct from p_operation -> 'basis' then raise sqlstate 'PT409'; end if;
    if exists (select 1 from private.course_generation_turns t where t.version_id = draft.id
      and t.request_key = request_id) then raise sqlstate 'PT409'; end if;
    outcome := 'send';
    reply := jsonb_build_object('kind', p_operation ->> 'replyKind', 'target', target);
    update private.course_generation_preferences set revision = revision + 1 where version_id = draft.id
      returning revision into turn_revision;
    insert into private.course_generation_turns(version_id, request_key, revision, message, reply, revision_reply)
      values (draft.id, request_id, turn_revision, p_operation ->> 'message', p_operation ->> 'reply', reply);
  elsif operation in ('dismiss', 'apply', 'refresh') then
    select * into proposal from private.course_generation_proposals p
      where p.id = (p_operation ->> 'proposalId')::uuid and p.version_id = draft.id and p.actor_id = actor;
    if not found or private.course_revision_proposal_json(draft, proposal) ->> 'status' <> 'pending' then
      raise sqlstate 'PT409';
    end if;
    if operation = 'dismiss' then
      update private.course_generation_proposals set status = 'dismissed'
        where id = proposal.id returning * into proposal;
      outcome := 'dismissed';
    else
      if proposal.target is distinct from target or private.course_revision_target_basis(draft, target)
          is distinct from p_operation -> 'basis' then raise sqlstate 'PT409'; end if;
      if (operation = 'apply') is distinct from (not exists (
        select 1 from jsonb_array_elements_text(proposal.payload -> 'dependsOn') as field(name)
        where proposal.payload -> 'before' -> field.name is distinct from p_operation -> 'working' -> field.name
      )) then raise sqlstate 'PT409'; end if;
      outcome := 'apply';
      if operation = 'refresh' then
        outcome := 'refreshed';
        update private.course_generation_preferences set revision = revision + 1 where version_id = draft.id
          returning revision into turn_revision;
        insert into private.course_generation_turns(version_id, request_key, revision, message, reply, revision_reply)
          values (draft.id, request_id, turn_revision, 'Refresh proposal comparison', p_operation ->> 'reply',
            jsonb_build_object('kind', p_operation ->> 'replyKind', 'target', target));
        if new_proposal is null then
          update private.course_generation_proposals set status = 'superseded'
            where id = proposal.id returning * into proposal;
        end if;
      end if;
    end if;
  else
    raise invalid_parameter_value;
  end if;

  if new_proposal is not null then
    if outcome not in ('send', 'refreshed')
      or new_proposal -> 'target' is distinct from target
      or jsonb_build_object('draftRevision', new_proposal -> 'draftRevision',
        'assessmentRevision', new_proposal -> 'assessmentRevision') is distinct from p_operation -> 'basis'
      or not exists (
        select 1 from private.course_generation_citations c where c.version_id = draft.id
          and c.entity_kind = target ->> 'kind' and c.entity_id = coalesce(target ->> 'lessonId', target ->> 'questionId')::uuid
      ) then raise invalid_parameter_value;
    end if;
    update private.course_generation_proposals set status = 'superseded'
      where version_id = draft.id and course_generation_proposals.target = new_proposal -> 'target' and status = 'pending';
    insert into private.course_generation_proposals(id, version_id, turn_key, actor_id, payload)
      values ((new_proposal ->> 'id')::uuid, draft.id, request_id, actor, new_proposal)
      returning * into proposal;
  end if;

  insert into private.course_generation_revision_requests(version_id, request_key, fingerprint, outcome, proposal_id)
    values (draft.id, request_id, fingerprint, outcome, proposal.id);
  return jsonb_build_object('outcome', outcome, 'chat', private.course_revision_chat_snapshot(draft),
    'proposal', case when proposal.id is not null then private.course_revision_proposal_json(draft, proposal) end);
end;
$$;

revoke all on function private.course_revision_target_fields(uuid,jsonb),
  private.course_revision_target_basis(public.course_versions,jsonb),
  private.course_revision_proposal_json(public.course_versions,private.course_generation_proposals),
  private.course_revision_chat_snapshot(public.course_versions),
  private.course_revision_candidates(uuid),
  private.read_course_revision_chat(uuid,uuid,integer,text),
  private.course_revision_context(public.course_versions,jsonb),
  public.course_revision_operation(uuid,jsonb,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.read_course_revision_chat(uuid,uuid,integer,text) to authenticated;
grant execute on function public.course_revision_operation(uuid,jsonb,jsonb) to service_role;

create function private.save_course_revision_proposals(
  p_version uuid, p_actor uuid, p_revision integer, p_assessments jsonb, p_ids jsonb
) returns jsonb language sql set search_path = '' as $$
  with saved as (
    update private.course_generation_proposals p set status = 'saved'
    where p.version_id = p_version and p.actor_id = p_actor and p.status = 'pending'
      and p_ids ? p.id::text and (p.payload ->> 'draftRevision')::integer = p_revision
      and (p.target ->> 'kind' = 'lesson' or p.payload -> 'assessmentRevision' =
        p_assessments -> (p.target ->> 'assessmentId'))
      and exists (
        select 1 from private.course_generation_revision_requests r where r.proposal_id = p.id and r.outcome = 'apply'
      )
      and not exists (
        select 1 from jsonb_array_elements_text(p.payload -> 'changedFields') as field(name)
        where private.course_revision_target_fields(p_version, p.target) -> field.name
          is distinct from p.payload -> 'after' -> field.name
      )
    returning id
  )
  select coalesce(jsonb_agg(id order by id), '[]'::jsonb) from saved;
$$;
revoke all on function private.save_course_revision_proposals(uuid,uuid,integer,jsonb,jsonb)
  from public, anon, authenticated, service_role;

create or replace function private.save_course_workspace(p_request_key uuid, p_workspace jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  fingerprint bytea := sha256(convert_to(p_workspace::text, 'UTF8'));
  previous private.course_workspace_saves;
  version_id uuid := (p_workspace ->> 'version_id')::uuid;
  expected_revision integer := (p_workspace ->> 'draft_revision')::integer;
  draft_format text := p_workspace ->> 'format';
  course_changes jsonb := nullif(p_workspace -> 'course', 'null'::jsonb);
  assessment_edits jsonb := p_workspace -> 'assessments';
  expected_assessments jsonb := p_workspace -> 'assessment_revisions';
  deletions jsonb := p_workspace -> 'deleted_assessment_ids';
  draft public.course_versions;
  assessment public.assessment_versions;
  new_assessment_id uuid;
  edited record;
  deleted_id uuid;
  assessment_revisions jsonb;
  assessment_ids jsonb := '{}'::jsonb;
  result jsonb;
  proposal_ids jsonb := p_workspace -> 'applied_proposal_ids';
begin
  if p_request_key is null or jsonb_typeof(p_workspace) is distinct from 'object'
    or draft_format is null or draft_format not in ('text', 'video')
    or (version_id is null) <> (expected_revision is null)
    or (course_changes is not null and jsonb_typeof(course_changes) <> 'object')
    or jsonb_typeof(assessment_edits) is distinct from 'array'
    or jsonb_typeof(expected_assessments) is distinct from 'object'
    or jsonb_typeof(deletions) is distinct from 'array'
    or (proposal_ids is not null and (
      jsonb_typeof(proposal_ids) <> 'array' or jsonb_array_length(proposal_ids) > 250
    ))
  then
    raise exception 'Expected a course workspace save request' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(actor::text || '/' || p_request_key::text, 5250205));
  select * into previous from private.course_workspace_saves s
    where s.professor_id = actor and s.request_key = p_request_key;
  if found then
    if previous.input_fingerprint is distinct from fingerprint then
      raise exception 'Request key already identifies a different draft save' using errcode = 'PT409';
    end if;
    if not exists (
      select 1 from public.course_versions v join public.courses c on c.id = v.course_id
      where v.id = (previous.result ->> 'version_id')::uuid and c.professor_id = actor
    ) then
      raise exception 'The saved draft is no longer available' using errcode = 'PT409';
    end if;
    return previous.result;
  end if;

  -- Match the graph -> course -> assessment lock order of existing mutations.
  if course_changes is not null then
    perform pg_advisory_xact_lock(5250201);
  end if;
  if version_id is null then
    if nullif(btrim(course_changes ->> 'title'), '') is null then
      raise exception 'Enter a working title' using errcode = '22023';
    end if;
    draft := private.create_course_draft(course_changes ->> 'title', draft_format);
  else
    draft := private.lock_course_draft(version_id);
    perform private.check_draft_revision(draft.draft_revision, expected_revision, draft.published_at);
    if draft.format <> draft_format then
      raise exception 'The course format has changed' using errcode = 'PT409';
    end if;
  end if;

  select coalesce(jsonb_object_agg(v.id, v.draft_revision), '{}'::jsonb) into assessment_revisions
    from public.assessment_versions v where v.course_version_id = draft.id;
  if assessment_revisions is distinct from expected_assessments then
    raise exception 'The course assessments have changed' using errcode = 'PT409';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(assessment_edits) as edit(id uuid, changes jsonb)
    group by edit.id
    having edit.id is null or count(*) > 1 or bool_or(
      jsonb_typeof(edit.changes) is distinct from 'object' or deletions ? edit.id::text
    )
  ) then
    raise exception 'Expected distinct assessment changes' using errcode = '22023';
  end if;

  for deleted_id in select value::uuid from jsonb_array_elements_text(deletions)
  loop
    if deleted_id is null or not (assessment_revisions ? deleted_id::text) then
      raise exception 'Assessment does not belong to this draft' using errcode = '22023';
    end if;
    perform private.delete_assessment_draft(deleted_id, (assessment_revisions ->> deleted_id::text)::integer);
  end loop;

  if course_changes is not null then
    -- Questions replaced later in this transaction may still reference lessons being removed now.
    if course_changes ? 'lessons' then
      delete from public.question_lesson_refs r
      using jsonb_to_recordset(assessment_edits) as edit(id uuid, changes jsonb)
      where r.course_version_id = draft.id and r.assessment_version_id = edit.id
        and edit.changes ? 'questions';
    end if;
    draft := private.save_course_draft(draft.id, draft.draft_revision, course_changes);
  end if;

  for edited in select * from jsonb_to_recordset(assessment_edits) as edit(id uuid, changes jsonb)
  loop
    if assessment_revisions ? edited.id::text then
      select v.* into strict assessment
        from public.assessment_versions v where v.course_version_id = draft.id and v.id = edited.id;
    else
      -- The workspace receipt already guards creation and the parent draft is locked.
      insert into public.assessments (purpose, course_id, author_id)
      values ('course', draft.course_id, actor) returning id into new_assessment_id;
      insert into public.assessment_versions (assessment_id, purpose, version_number, course_version_id, course_id)
      values (new_assessment_id, 'course', 1, draft.id, draft.course_id) returning * into assessment;
      assessment_ids := assessment_ids || jsonb_build_object(edited.id, assessment.id);
    end if;
    assessment := private.save_assessment_draft(assessment.id, assessment.draft_revision, edited.changes);
  end loop;

  select jsonb_build_object(
    'version_id', draft.id,
    'draft_revision', draft.draft_revision,
    'assessment_revisions', coalesce(jsonb_object_agg(v.id, v.draft_revision), '{}'::jsonb),
    'assessment_ids', assessment_ids
  ) into result
    from public.assessment_versions v where v.course_version_id = draft.id;
  if proposal_ids is not null then
    result := result || jsonb_build_object('saved_proposal_ids',
      private.save_course_revision_proposals(draft.id, actor, expected_revision, expected_assessments, proposal_ids));
  end if;

  insert into private.course_workspace_saves (professor_id, request_key, input_fingerprint, result)
    values (actor, p_request_key, fingerprint, result);
  return result;
end;
$$;
