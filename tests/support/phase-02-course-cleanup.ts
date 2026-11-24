import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { assertHostedTestReadiness, isRunOwnedFixture } from "./hosted-project";

const execFileAsync = promisify(execFile);
const TEST_PROJECT = "hoshihrcjuklyyhacktd";

export async function removeFixtureCourses(runId: string, professorId: string): Promise<void> {
  if (!isRunOwnedFixture(runId, `${runId}-cleanup`) || !z.uuid().safeParse(professorId).success) {
    throw new Error("Course cleanup requires a run-labelled fixture owner.");
  }
  await assertHostedTestReadiness();

  // IDs and run labels are verified above and checked again against hosted Auth records.
  const sql = `
    do $fixture_cleanup$
    <<fixture>>
    declare
      owner_id constant uuid := '${professorId}';
      label_prefix constant text := '${runId}-';
      course_ids uuid[];
    begin
      if not exists (
        select 1 from auth.users u
        where u.id = owner_id and starts_with(split_part(u.email, '@', 1), label_prefix)
      ) then raise exception 'Fixture course owner is outside the active test run'; end if;

      select coalesce(array_agg(owned.id), '{}'::uuid[]) into course_ids
      from (select c.id from public.courses c where c.professor_id = owner_id order by c.id for update) owned;

      if exists (
        select 1 from (
          select student_id from public.enrollments where course_id = any(course_ids)
          union
          select student_id from public.course_bookmarks where course_id = any(course_ids)
        ) linked
        where not exists (
          select 1 from auth.users u
          where u.id = linked.student_id and starts_with(split_part(u.email, '@', 1), label_prefix)
        )
      ) then raise exception 'Fixture course is linked to a user outside the active test run'; end if;

      delete from public.completion_assessment_evidence e using public.course_completions c
        where e.completion_id = c.id and c.course_id = any(course_ids);
      delete from public.course_completions where course_id = any(course_ids);
      delete from public.attempt_answers a using public.assessment_attempts t, public.enrollments e
        where a.attempt_id = t.id and t.enrollment_id = e.id and e.course_id = any(course_ids);
      delete from public.attempt_topic_results r using public.assessment_attempts t, public.enrollments e
        where r.attempt_id = t.id and t.enrollment_id = e.id and e.course_id = any(course_ids);
      delete from public.assessment_attempts t using public.enrollments e
        where t.enrollment_id = e.id and e.course_id = any(course_ids);
      delete from public.lesson_progress p using public.enrollments e
        where p.enrollment_id = e.id and e.course_id = any(course_ids);
      delete from public.enrollments where course_id = any(course_ids);
      delete from public.course_bookmarks where course_id = any(course_ids);
      delete from public.assessment_versions where course_id = any(course_ids);
      delete from public.assessments where course_id = any(course_ids);
      delete from public.course_specialisations where course_id = any(course_ids);
      update public.courses set current_published_version_id = null, availability = 'draft'
        where id = any(course_ids);
      delete from public.course_versions where course_id = any(course_ids);
      delete from public.courses where id = any(course_ids);
      if to_regclass('private.course_file_uploads') is not null then
        -- Keep unfinished receipts so the worker can reconcile late Storage writes.
        delete from private.course_file_uploads receipt where receipt.owner_id = fixture.owner_id
          and receipt.committed_at is not null
          and not exists (
            select 1 from storage.objects object where object.bucket_id = 'private-course-files'
              and object.name = receipt.object_key
          );
      end if;
    end
    $fixture_cleanup$;
  `;

  try {
    await execFileAsync(
      process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
      ["db", "query", `--remote=${TEST_PROJECT}`, "--yes", sql],
      { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 },
    );
  } catch (error) {
    throw new Error(`Could not clean run-owned courses for ${runId} and professor ${professorId}.`, { cause: error });
  }
}
