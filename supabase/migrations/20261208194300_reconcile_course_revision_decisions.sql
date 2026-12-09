-- A proposal can be superseded or dismissed after its content is applied in another tab.
alter table private.course_generation_proposals add column saved_at timestamptz;

create or replace function private.course_revision_proposal_json(p_draft public.course_versions, p_proposal private.course_generation_proposals)
returns jsonb language sql stable set search_path = '' as $$
  select p_proposal.payload || jsonb_build_object('status', case
    when p_proposal.saved_at is not null then 'saved'
    when p_proposal.status = 'pending' and private.course_revision_target_basis(p_draft, p_proposal.target)
      is distinct from jsonb_build_object('draftRevision', p_proposal.payload -> 'draftRevision',
        'assessmentRevision', p_proposal.payload -> 'assessmentRevision')
    then 'stale' else p_proposal.status end);
$$;

create or replace function private.read_course_revision_chat(p_version uuid, p_request uuid, p_revision integer, p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions := private.lock_course_draft(p_version);
begin
  if draft.format <> 'text' or draft.published_at is not null then raise insufficient_privilege; end if;
  if p_request is null then return private.course_revision_chat_snapshot(draft); end if;
  if exists (select 1 from public.processing_jobs j where j.live_target_version_id = draft.id
      and j.kind = 'course_draft' and j.state = 'succeeded') and (
    exists (select 1 from public.lessons l where l.course_version_id = draft.id)
    or exists (select 1 from public.assessment_versions a where a.course_version_id = draft.id)
  ) then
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

create or replace function public.course_revision_operation(p_version uuid, p_claims jsonb, p_operation jsonb)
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
    and j.kind = 'course_draft' and j.state = 'succeeded') or (
    not exists (select 1 from public.lessons l where l.course_version_id = draft.id)
    and not exists (select 1 from public.assessment_versions a where a.course_version_id = draft.id)
  ) then raise sqlstate 'PT409'; end if;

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
      -- Invalidate follow-ups prepared against the proposal that was just dismissed.
      update private.course_generation_preferences set revision = revision + 1 where version_id = draft.id;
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

create or replace function private.save_course_revision_proposals(
  p_version uuid, p_actor uuid, p_revision integer, p_assessments jsonb, p_ids jsonb
) returns jsonb language sql set search_path = '' as $$
  with saved as (
    update private.course_generation_proposals p set saved_at = statement_timestamp(),
      status = case when p.status = 'pending' then 'saved' else p.status end
    where p.version_id = p_version and p.actor_id = p_actor and p.saved_at is null and p.status <> 'saved'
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
