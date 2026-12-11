alter table public.extraction_runs
  add column additions jsonb not null default '[]'::jsonb check (jsonb_typeof(additions) = 'array'),
  add column generation_draft_revision integer check (
    generation_draft_revision is null or (generation_draft_revision > 0 and confirmed_revision is not null)
  );

create function private.manage_extraction_review(
  p_run_id uuid, p_expected_draft_revision integer, p_expected_review_revision integer,
  p_corrected_text jsonb, p_additions jsonb, p_operation text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_phase_02_role('professor');
  run public.extraction_runs;
  job public.processing_jobs;
  draft public.course_versions;
  review jsonb;
  file jsonb;
  proposed_text jsonb;
  proposed_additions jsonb;
  usable boolean;
  characters bigint;
  addition_characters bigint;
  confirm boolean := p_operation in ('confirm', 'generate');
  generation boolean := p_operation in ('generate', 'read_confirmed');
  changed boolean;
begin
  if p_operation is null or p_operation not in ('read', 'save', 'confirm', 'generate', 'read_confirmed') then
    raise exception 'Invalid extraction review operation' using errcode = '22023';
  end if;
  select j.* into job from public.processing_jobs j
    join public.extraction_runs r on r.job_id = j.id where r.id = p_run_id and j.owner_id = actor;
  if not found then raise exception 'Extraction review is unavailable' using errcode = '42501'; end if;
  file := private.authorized_source_file(job.source_file_id, null);
  if file is null then raise exception 'Extraction source is unavailable' using errcode = '42501'; end if;

  if p_operation <> 'read' then
    if p_expected_review_revision is null then
      raise exception 'Specify the reviewed extraction revision' using errcode = '22023';
    end if;
    draft := private.lock_course_draft(job.live_target_version_id);
    perform private.check_draft_revision(draft.draft_revision, p_expected_draft_revision, draft.published_at);
  end if;

  if generation then
    if not exists (
      select 1 from public.courses where id = draft.course_id and availability in ('draft', 'published')
    ) then raise exception 'Draft is unavailable' using errcode = '42501'; end if;
    if job.id is distinct from (
      select id from public.processing_jobs
      where owner_id = actor and live_target_version_id = draft.id and kind = 'document_extraction'
      order by accepted_at desc, id desc limit 1
    ) then raise exception 'A newer document import is available' using errcode = 'PT409'; end if;
    if exists (select 1 from public.lessons where course_version_id = draft.id)
      or exists (select 1 from public.assessment_versions where course_version_id = draft.id)
    then raise exception 'Generation requires an empty draft' using errcode = '23514'; end if;
  end if;

  select * into strict run from public.extraction_runs where id = p_run_id for update;
  if p_operation <> 'read' then
    if run.outcome <> 'succeeded' or job.state <> 'succeeded' or draft.format <> 'text' then
      raise exception 'Extraction is unavailable for confirmation' using errcode = '23514';
    end if;
    if run.review_revision is distinct from p_expected_review_revision then
      raise exception 'Extraction review revision has changed' using errcode = 'PT409';
    end if;
  end if;

  if p_operation = 'read_confirmed' then
    if run.confirmed_revision is distinct from run.review_revision or run.confirmed_by is distinct from actor
      or run.generation_draft_revision is distinct from draft.draft_revision
    then raise exception 'Confirm the current source for generation' using errcode = 'PT409'; end if;
  elsif p_operation <> 'read' then
    proposed_text := coalesce(p_corrected_text, run.corrected_text);
    proposed_additions := coalesce(p_additions, run.additions);
    if jsonb_typeof(proposed_text) <> 'object' or jsonb_typeof(proposed_additions) <> 'array' then
      raise exception 'Invalid extraction review edits' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_each(proposed_text) e where jsonb_typeof(e.value) <> 'string' or not exists (
        select 1 from public.source_segments s where s.extraction_run_id = run.id
          and s.id::text = e.key and s.method <> 'unreadable'
      )
    ) then raise exception 'Invalid extraction corrections' using errcode = '22023'; end if;
    if exists (
      select 1 from jsonb_array_elements(proposed_additions) a(value)
      where case when jsonb_typeof(a.value) <> 'object' then true else
        (a.value - array['id', 'segment_id', 'text', 'figure_label']) <> '{}'::jsonb
        or jsonb_typeof(a.value -> 'id') is distinct from 'string'
        or (a.value ->> 'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or jsonb_typeof(a.value -> 'segment_id') is distinct from 'string'
        or jsonb_typeof(a.value -> 'text') is distinct from 'string'
        or private.nonblank_learning_text(a.value ->> 'text') is null
        or (a.value ? 'figure_label' and (
          jsonb_typeof(a.value -> 'figure_label') <> 'string'
          or private.nonblank_learning_text(a.value ->> 'figure_label') is null
        ))
        or not exists (
          select 1 from public.source_segments s where s.extraction_run_id = run.id
            and s.id::text = a.value ->> 'segment_id'
        )
      end
    ) or exists (
      select 1 from jsonb_array_elements(proposed_additions) a(value)
      group by a.value ->> 'id' having count(*) > 1
    ) then raise exception 'Invalid extraction additions' using errcode = '22023'; end if;

    select coalesce(sum(length(text)), 0),
      coalesce(bool_or(method <> 'unreadable' and private.nonblank_learning_text(text) is not null), false)
      into characters, usable from (
        select coalesce(proposed_text ->> s.id::text, s.text) as text, s.method
        from public.source_segments s where s.extraction_run_id = run.id
      ) corrected;
    select coalesce(sum(length(a.value ->> 'text') + coalesce(length(a.value ->> 'figure_label'), 0)), 0)
      into addition_characters from jsonb_array_elements(proposed_additions) a(value);
    if characters + addition_characters > 100000 or (confirm and not usable and addition_characters = 0) then
      raise exception 'Extraction content violates review bounds' using errcode = '23514';
    end if;

    changed := (proposed_text, proposed_additions) is distinct from (run.corrected_text, run.additions);
    if changed or (confirm and run.confirmed_revision is null)
      or (generation and run.generation_draft_revision is distinct from draft.draft_revision)
    then
      update public.extraction_runs set corrected_text = proposed_text, additions = proposed_additions,
        review_revision = review_revision + changed::integer,
        confirmed_revision = case when confirm then review_revision + changed::integer end,
        confirmed_by = case when confirm then actor end,
        confirmed_at = case when confirm then
          case when changed then clock_timestamp() else coalesce(run.confirmed_at, clock_timestamp()) end
        end,
        generation_draft_revision = case when generation then draft.draft_revision end
      where id = run.id returning * into run;
    end if;
  end if;

  review := jsonb_build_object(
    'id', run.id, 'job_id', run.job_id, 'source_file_id', run.source_file_id,
    'original_filename', file -> 'original_filename', 'media_type', file -> 'media_type',
    'extractor_version', run.extractor_version, 'outcome', run.outcome, 'warnings', run.warnings,
    'started_at', run.started_at, 'finished_at', run.finished_at, 'additions', run.additions,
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
  if p_operation = 'read_confirmed' then
    return jsonb_build_object('draft_id', draft.id, 'draft_revision', draft.draft_revision, 'review', review);
  end if;
  return review;
end;
$$;

create or replace function private.review_extraction(
  p_run_id uuid, p_expected_draft_revision integer, p_expected_review_revision integer,
  p_corrected_text jsonb, p_confirm boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_corrected_text is not null and p_confirm then
    raise exception 'Specify one extraction review operation' using errcode = '22023';
  end if;
  return private.manage_extraction_review($1, $2, $3, $4, null,
    case when p_confirm then 'confirm' when p_corrected_text is not null then 'save' else 'read' end);
end;
$$;

create function public.save_extraction_review(
  p_run_id uuid, p_expected_draft_revision integer, p_expected_review_revision integer,
  p_corrected_text jsonb, p_additions jsonb
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.manage_extraction_review($1, $2, $3, $4, $5, 'save');
$$;

create function public.confirm_extraction_for_generation(
  p_run_id uuid, p_expected_draft_revision integer, p_expected_review_revision integer,
  p_corrected_text jsonb default null, p_additions jsonb default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.manage_extraction_review($1, $2, $3, $4, $5, 'generate');
$$;

create function public.confirmed_generation_source(
  p_run_id uuid, p_expected_draft_revision integer, p_expected_review_revision integer
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.manage_extraction_review($1, $2, $3, null, null, 'read_confirmed');
$$;

revoke all on function private.manage_extraction_review(uuid,integer,integer,jsonb,jsonb,text),
  public.save_extraction_review(uuid,integer,integer,jsonb,jsonb),
  public.confirm_extraction_for_generation(uuid,integer,integer,jsonb,jsonb),
  public.confirmed_generation_source(uuid,integer,integer)
from public, anon, authenticated, service_role;

grant execute on function private.manage_extraction_review(uuid,integer,integer,jsonb,jsonb,text),
  public.save_extraction_review(uuid,integer,integer,jsonb,jsonb),
  public.confirm_extraction_for_generation(uuid,integer,integer,jsonb,jsonb),
  public.confirmed_generation_source(uuid,integer,integer)
to authenticated;
