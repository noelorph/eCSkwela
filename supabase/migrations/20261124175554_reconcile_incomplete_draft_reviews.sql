-- Reconcile review markers written before learning-content validation.
do $$
declare
  course_draft public.course_versions;
  diagnostic_draft public.assessment_versions;
begin
  -- Lock the editable version before inspecting its lessons, assessments or extraction reviews.
  for course_draft in
    select v.* from public.course_versions v
    where v.published_at is null order by v.id for update
  loop
    if course_draft.reviewed_revision is not null and not private.has_complete_course_content(course_draft) then
      update public.course_versions set reviewed_revision = null, reviewed_by = null, reviewed_at = null
      where id = course_draft.id;
    end if;

    update public.assessment_versions v
    set reviewed_revision = null, reviewed_by = null, reviewed_at = null
    where v.course_version_id = course_draft.id and v.published_at is null
      and v.reviewed_revision is not null and not private.has_complete_assessment_content(v);

    if course_draft.format = 'text' then
      update public.extraction_runs r set confirmed_revision = null, confirmed_by = null, confirmed_at = null
      from public.processing_jobs j
      where j.id = r.job_id and j.live_target_version_id = course_draft.id and j.state = 'succeeded'
        and r.confirmed_revision is not null and not exists (
          select 1 from public.source_segments s
          where s.extraction_run_id = r.id and s.method <> 'unreadable'
            and private.nonblank_learning_text(coalesce(r.corrected_text ->> s.id::text, s.text)) is not null
        );
    end if;
  end loop;

  for diagnostic_draft in
    select v.* from public.assessment_versions v
    where v.purpose = 'diagnostic' and v.published_at is null and v.reviewed_revision is not null
    order by v.id for update
  loop
    if not private.has_complete_assessment_content(diagnostic_draft) then
      update public.assessment_versions set reviewed_revision = null, reviewed_by = null, reviewed_at = null
      where id = diagnostic_draft.id;
    end if;
  end loop;
end;
$$;
