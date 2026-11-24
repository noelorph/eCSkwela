-- Match the authoring UI's String.prototype.trim() without changing stored content.
create function private.nonblank_learning_text(value text) returns text
language sql immutable strict set search_path = '' as $$
  select nullif(btrim(value, U&'\0009\000A\000B\000C\000D\0020\00A0\1680'
    '\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
$$;

create function private.has_complete_course_content(p_version public.course_versions) returns boolean
language sql stable strict set search_path = '' as $$
  select private.nonblank_learning_text((p_version).title) is not null
    and private.nonblank_learning_text((p_version).summary) is not null
    and exists (select 1 from public.lessons l where l.course_version_id = (p_version).id)
    and not exists (
      select 1 from public.lessons l where l.course_version_id = (p_version).id
        and (private.nonblank_learning_text(l.title) is null
          or ((p_version).format = 'text' and private.nonblank_learning_text(l.body_markdown) is null)
          or ((p_version).format = 'video' and (
            l.video_file_id is null or l.caption_file_id is null
            or private.nonblank_learning_text(l.transcript_markdown) is null
          )))
    );
$$;

create function private.has_complete_assessment_content(p_version public.assessment_versions) returns boolean
language sql stable strict set search_path = '' as $$
  select private.nonblank_learning_text((p_version).title) is not null
    and exists (select 1 from public.questions q where q.assessment_version_id = (p_version).id)
    and not exists (
      select 1 from public.questions q
      where q.assessment_version_id = (p_version).id and (
        q.type is null or private.nonblank_learning_text(q.prompt) is null
        or not exists (select 1 from private.answer_keys k where k.question_id = q.id and k.correct_option_id is not null)
        or exists (
          select 1 from public.question_options o where o.question_id = q.id and private.nonblank_learning_text(o.text) is null
        )
        or (q.type = 'multiple_choice' and (
          select count(*) from public.question_options o where o.question_id = q.id
        ) < 2)
        or (q.type = 'true_false' and (
          select array_agg(option_text order by option_text)
          from (
            select lower(private.nonblank_learning_text(o.text)) as option_text
            from public.question_options o where o.question_id = q.id
          ) normalized
        ) is distinct from array['false', 'true'])
        or ((p_version).purpose = 'diagnostic' and not exists (
          select 1 from public.question_topics t where t.question_id = q.id
        ))
      )
    );
$$;

revoke all on function private.nonblank_learning_text(text),
  private.has_complete_course_content(public.course_versions),
  private.has_complete_assessment_content(public.assessment_versions)
  from public, anon, authenticated, service_role;

create or replace function private.review_course_draft(p_version_id uuid, p_expected_revision integer)
returns public.course_versions language plpgsql security definer set search_path = '' as $$
declare draft public.course_versions := private.lock_course_draft(p_version_id);
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);
  if not private.has_complete_course_content(draft) then
    raise exception 'Complete the course title, summary and lessons before review' using errcode = '23514';
  end if;

  update public.course_versions set reviewed_revision = draft_revision, reviewed_by = auth.uid(),
    reviewed_at = now(), updated_at = now() where id = draft.id returning * into draft;
  return draft;
end;
$$;

create or replace function private.review_assessment_draft(p_version_id uuid, p_expected_revision integer)
returns public.assessment_versions language plpgsql security definer set search_path = '' as $$
declare
  draft public.assessment_versions := private.lock_assessment_draft(p_version_id);
  policy jsonb := draft.policy;
begin
  perform private.check_draft_revision(draft.draft_revision, p_expected_revision, draft.published_at);

  if not private.has_complete_assessment_content(draft) then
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

create or replace function private.publish_course(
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
    raise exception 'The assessment drafts have changed' using errcode = 'PT409';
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

  -- Reviews recorded before this validation was added can still exist on unpublished drafts.
  if not private.has_complete_course_content(draft) then
    raise exception 'Complete the course title, summary and lessons before publishing' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.assessment_versions v
    where v.course_version_id = draft.id and not private.has_complete_assessment_content(v)
  ) then
    raise exception 'Complete the title, questions, options, answer keys and applicable mappings for every assessment before publishing'
      using errcode = '23514';
  end if;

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

create or replace function private.publish_diagnostic(p_version_id uuid, p_expected_revision integer)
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
  if not private.has_complete_assessment_content(draft) then
    raise exception 'Complete the diagnostic title, questions, options, answer keys and topic mappings before publishing'
      using errcode = '23514';
  end if;
  update public.assessment_versions set published_by = auth.uid(), published_at = now(), updated_at = now()
  where id = draft.id returning * into draft;
  return draft;
end;
$$;

create or replace function private.store_extraction_run(
  p_job public.processing_jobs, p_finished_at timestamptz, p_outcome text,
  p_extractor_version text, p_warnings text[], p_segments jsonb
) returns void language plpgsql set search_path = '' as $$
declare
  run_id uuid;
  file_type text;
begin
  if jsonb_typeof(p_segments) is distinct from 'array' or cardinality(p_warnings) > 100
    or exists (select 1 from unnest(p_warnings) w where w is null or w !~ '^[a-z][a-z0-9_]{0,79}$') then
    raise exception 'Invalid extraction result' using errcode = '22023';
  end if;
  select media_type into file_type from public.source_files where id = p_job.source_file_id;
  insert into public.extraction_runs (job_id, source_file_id, extractor_version, outcome, warnings, started_at, finished_at)
    values (p_job.id, p_job.source_file_id, p_extractor_version, p_outcome, p_warnings, p_job.started_at, p_finished_at)
    returning id into run_id;
  insert into public.source_segments (extraction_run_id, position, text, page_number, slide_number, method, warnings)
  select run_id, position, text, page_number, slide_number, method, coalesce(warnings, '{}')
  from jsonb_to_recordset(p_segments)
    as s(position integer, text text, page_number integer, slide_number integer, method text, warnings text[]);
  if exists (
    select 1 from public.source_segments where extraction_run_id = run_id and (
      (page_number is not null and file_type <> 'application/pdf')
      or (slide_number is not null and file_type <> 'application/vnd.openxmlformats-officedocument.presentationml.presentation')
      or (method = 'unreadable' and text <> '')
      or cardinality(warnings) > 100
      or exists (select 1 from unnest(warnings) w where w is null or w !~ '^[a-z][a-z0-9_]{0,79}$')
    )
  ) or (
    select coalesce(sum(length(s.text)), 0) > 100000
      or (p_outcome = 'succeeded' and not coalesce(
        bool_or(s.method <> 'unreadable' and private.nonblank_learning_text(s.text) is not null), false
      ))
    from public.source_segments s where s.extraction_run_id = run_id
  ) then raise exception 'Extraction content violates source bounds' using errcode = '23514'; end if;
end;
$$;

create or replace function private.review_extraction(
  p_run_id uuid, p_expected_draft_revision integer, p_expected_review_revision integer,
  p_corrected_text jsonb, p_confirm boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  run public.extraction_runs;
  job public.processing_jobs;
  draft public.course_versions;
  proposed jsonb;
  usable boolean;
  characters bigint;
begin
  select j.* into job from public.processing_jobs j
    join public.extraction_runs r on r.job_id = j.id where r.id = p_run_id and j.owner_id = actor;
  if not found then raise exception 'Extraction review is unavailable' using errcode = '42501'; end if;
  if p_corrected_text is not null or p_confirm then
    if (p_corrected_text is not null and p_confirm) or p_expected_review_revision is null then
      raise exception 'Specify one extraction review operation and its revision' using errcode = '22023';
    end if;
    draft := private.lock_course_draft(job.live_target_version_id);
    perform private.check_draft_revision(draft.draft_revision, p_expected_draft_revision, draft.published_at);
  end if;
  select * into run from public.extraction_runs where id = p_run_id for update;
  if p_corrected_text is not null or p_confirm then
    if run.outcome <> 'succeeded' or draft.format <> 'text' then
      raise exception 'Extraction is unavailable for confirmation' using errcode = '23514';
    end if;
    if run.review_revision is distinct from p_expected_review_revision then
      raise exception 'Extraction review revision has changed' using errcode = 'PT409';
    end if;
    proposed := coalesce(p_corrected_text, run.corrected_text);
    if jsonb_typeof(proposed) <> 'object' or exists (
      select 1 from jsonb_each(proposed) e where jsonb_typeof(e.value) <> 'string' or not exists (
        select 1 from public.source_segments s where s.extraction_run_id = run.id
          and s.id::text = e.key and s.method <> 'unreadable'
      )
    ) then raise exception 'Invalid extraction corrections' using errcode = '22023'; end if;
    select coalesce(sum(length(text)), 0),
      coalesce(bool_or(method <> 'unreadable' and private.nonblank_learning_text(text) is not null), false)
      into characters, usable from (
        select coalesce(proposed ->> s.id::text, s.text) as text, s.method
        from public.source_segments s where s.extraction_run_id = run.id
      ) corrected;
    if characters > 100000 or (p_confirm and not usable) then
      raise exception 'Extraction content violates review bounds' using errcode = '23514';
    end if;
    if p_confirm and run.confirmed_revision is null then
      update public.extraction_runs set confirmed_revision = review_revision,
        confirmed_by = actor, confirmed_at = clock_timestamp()
      where id = run.id returning * into run;
    elsif p_corrected_text is not null and proposed is distinct from run.corrected_text then
      update public.extraction_runs set corrected_text = proposed, review_revision = review_revision + 1,
        confirmed_revision = null, confirmed_by = null, confirmed_at = null
      where id = run.id returning * into run;
    end if;
  end if;
  return jsonb_build_object(
    'id', run.id, 'job_id', run.job_id, 'source_file_id', run.source_file_id,
    'extractor_version', run.extractor_version, 'outcome', run.outcome, 'warnings', run.warnings,
    'started_at', run.started_at, 'finished_at', run.finished_at,
    'review_revision', run.review_revision, 'corrected_text', run.corrected_text,
    'confirmed_revision', run.confirmed_revision, 'confirmed_by', run.confirmed_by,
    'confirmed_at', run.confirmed_at, 'segments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'position', s.position, 'text', s.text, 'page_number', s.page_number,
        'slide_number', s.slide_number, 'method', s.method, 'warnings', s.warnings
      ) order by s.position), '[]'::jsonb)
      from public.source_segments s where extraction_run_id = run.id
    )
  );
end;
$$;

create or replace function private.check_phase_03_lesson_source() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  version_id uuid := case when tg_op = 'DELETE' then old.course_version_id else new.course_version_id end;
  version_format text;
  published timestamptz;
  course_owner uuid;
  previous_version_id uuid;
  source_text text;
  source_actor uuid;
  source_time timestamptz;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Replace draft source associations instead of changing them' using errcode = '55000';
  end if;
  select v.format, v.published_at, c.professor_id, c.current_published_version_id
    into version_format, published, course_owner, previous_version_id
  from public.course_versions v join public.courses c on c.id = v.course_id
  where v.id = version_id for update of v;
  if published is not null then
    raise exception 'Published lesson sources are immutable' using errcode = '55000';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if version_format is distinct from 'text' then
    raise exception 'Confirmed lesson source requires a text draft' using errcode = '23514';
  end if;

  -- The revision operation supplies an immutable snapshot from the current published version.
  -- The ordinary save supplies neither its text nor its confirmation metadata.
  if new.confirmed_text is not null or new.confirmed_by is not null or new.confirmed_at is not null then
    if not exists (
      select 1 from public.lesson_source_refs prior
      where prior.course_version_id = previous_version_id and prior.confirmed_by = course_owner
        and (prior.source_segment_id, prior.source_review_revision, prior.confirmed_text, prior.confirmed_by, prior.confirmed_at)
        = (new.source_segment_id, new.source_review_revision, new.confirmed_text, new.confirmed_by, new.confirmed_at)
    ) then
      raise exception 'Copied lesson source is unavailable' using errcode = '23514';
    end if;
    return new;
  end if;

  select coalesce(r.corrected_text ->> s.id::text, s.text), r.confirmed_by, r.confirmed_at
    into source_text, source_actor, source_time
  from public.source_segments s join public.extraction_runs r on r.id = s.extraction_run_id
  join public.processing_jobs j on j.id = r.job_id
  where s.id = new.source_segment_id and s.method <> 'unreadable'
    and j.live_target_version_id = version_id and j.owner_id = course_owner and j.state = 'succeeded'
    and r.outcome = 'succeeded' and r.confirmed_revision = new.source_review_revision
    and r.review_revision = new.source_review_revision and r.confirmed_by = course_owner
  for share of r;
  if private.nonblank_learning_text(source_text) is null then
    raise exception 'The selected extraction has changed or is unavailable' using errcode = 'PT409';
  end if;
  new.confirmed_text := source_text;
  new.confirmed_by := source_actor;
  new.confirmed_at := source_time;
  return new;
end;
$$;
