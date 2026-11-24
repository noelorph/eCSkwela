import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/lib/supabase/database.types";
import { authenticatorCode } from "./authenticator-code";
import {
  assertHostedTestConfiguration,
  assertHostedTestReadiness,
  assignFixtureAdministrator,
  createFixtureRunId,
  createFixtureUser,
  deleteFixtureUser,
  isRunOwnedFixture,
} from "./hosted-project";
import { removeFixtureCourses } from "./phase-02-course-cleanup";

const execFileAsync = promisify(execFile);

interface AuthoringIdentity {
  id: string;
  email: string;
  client: SupabaseClient<Database>;
}

interface AuthoringFixtures {
  runId: string;
  password: string;
  owner: AuthoringIdentity;
  createAccount: (label: string, role: "professor" | "student") => Promise<AuthoringIdentity>;
  createTopic: () => Promise<string>;
  commissionDiagnostic: (assessmentId: string) => Promise<void>;
  setCourseAvailability: (courseId: string, availability: "archived" | "unpublished") => Promise<void>;
}

export async function withCourseAuthoringFixtures(
  runTest: (fixtures: AuthoringFixtures) => Promise<void>,
): Promise<void> {
  await assertHostedTestReadiness();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const runId = createFixtureRunId();
  const password = randomUUID();
  const ids: string[] = [];
  const topicId = randomUUID();
  const topicSlug = `${runId}-authoring-topic`;
  const failures: unknown[] = [];
  const professorIds: string[] = [];
  let ownerId: string | undefined;
  let topicRequested = false;
  let diagnosticId: string | undefined;

  async function fixture(label: string, role?: "professor" | "student"): Promise<AuthoringIdentity> {
    const email = `${runId}-${label}@example.com`;
    const id = await createFixtureUser(runId, email, password, role ? {
      full_name: `Course authoring fixture ${label}`,
      requested_role: role,
    } : undefined);
    ids.push(id);
    const client = createClient<Database>(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const signedIn = await client.auth.signInWithPassword({ email, password });
    if (signedIn.error || signedIn.data.user.id !== id) throw new Error("Could not sign in the authoring fixture.");
    return { id, email, client };
  }

  async function runFixtureSql(sql: string): Promise<void> {
    await assertHostedTestReadiness();
    // Callers interpolate validated fixture IDs or literal fixture values.
    const project = new URL(origin).hostname.split(".")[0];
    await execFileAsync(process.env.ECSKWELA_TEST_SUPABASE_CLI || "supabase",
      ["db", "query", `--remote=${project}`, "--yes", sql],
      { env: { ...process.env, DO_NOT_TRACK: "1" }, timeout: 30_000 });
  }

  try {
    const reviewer = await fixture("reviewer");
    const factor = await reviewer.client.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw new Error("Could not enroll the authoring fixture authenticator.");
    const verified = await reviewer.client.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: authenticatorCode(factor.data.totp.secret),
    });
    if (verified.error) throw new Error("Could not verify the authoring fixture authenticator.");
    await assignFixtureAdministrator(runId, reviewer.id, reviewer.client, factor.data.id);

    async function createAccount(label: string, role: "professor" | "student"): Promise<AuthoringIdentity> {
      const applicant = await fixture(label, role);
      const application = await applicant.client.from("account_applications").select("id").single();
      if (application.error) throw new Error("Could not read the authoring fixture application.");
      const decision = await reviewer.client.rpc("review_application_decision", {
        application_id: application.data.id,
        decision: "approved",
        decision_reason: runId,
      });
      const current = await applicant.client.rpc("current_access_role");
      if (decision.error || current.error || current.data !== role) {
        throw new Error("Could not approve the authoring fixture account.");
      }
      if (role === "professor") professorIds.push(applicant.id);
      return applicant;
    }

    const owner = await createAccount("owner", "professor");
    ownerId = owner.id;
    await runTest({
      runId,
      password,
      owner,
      createAccount,
      async createTopic() {
        topicRequested = true;
        await runFixtureSql(`
          insert into public.topics (id, slug, name) values ('${topicId}', '${topicSlug}', '${topicSlug}');
        `);
        return topicId;
      },
      async commissionDiagnostic(assessmentId) {
        if (diagnosticId || !isRunOwnedFixture(runId, owner.email.split("@")[0])) {
          throw new Error("Diagnostic setup requires a single assessment identity and a run-owned professor.");
        }
        diagnosticId = z.uuid().parse(assessmentId);
        await runFixtureSql(`
          do $fixture_diagnostic$
          begin
            if not exists (select 1 from auth.users where id = '${owner.id}' and starts_with(email, '${runId}-')) then
              raise exception 'Diagnostic author is outside the active test run';
            end if;
            insert into public.assessments (id, purpose, author_id)
            values ('${diagnosticId}', 'diagnostic', '${owner.id}');
          end
          $fixture_diagnostic$;
        `);
      },
      async setCourseAvailability(courseId, availability) {
        const id = z.uuid().parse(courseId);
        const state = z.enum(["archived", "unpublished"]).parse(availability);
        await runFixtureSql(`
          do $fixture_availability$
          begin
            update public.courses
            set availability = '${state}', moderated_by = '${reviewer.id}',
                moderated_at = now(), moderation_reason = '${runId}', updated_at = now()
            where id = '${id}' and professor_id = '${owner.id}' and current_published_version_id is not null
              and exists (select 1 from auth.users
                where id = '${owner.id}' and starts_with(email, '${runId}-'));
            if not found then raise exception 'Only a published course in this fixture run may be changed'; end if;
          end
          $fixture_availability$;
        `);
      },
    });
  } catch (error) {
    failures.push(error);
  } finally {
    let coursesRemoved = true;
    for (const professorId of professorIds) {
      try {
        await removeFixtureCourses(runId, professorId);
      } catch (error) {
        coursesRemoved = false;
        failures.push(error);
      }
    }
    let diagnosticRemoved = !diagnosticId;
    if (diagnosticId && ownerId) {
      try {
        await runFixtureSql(`
          do $fixture_diagnostic_cleanup$
          declare
            versions uuid[];
          begin
            perform 1 from public.assessments
            where id = '${diagnosticId}' and author_id = '${ownerId}' and purpose = 'diagnostic'
              and exists (select 1 from auth.users where id = '${ownerId}' and starts_with(email, '${runId}-'))
            for update;
            if not found then return; end if;

            select coalesce(array_agg(id), '{}'::uuid[]) into versions
            from public.assessment_versions where assessment_id = '${diagnosticId}';

            if exists (
              select 1 from public.assessment_attempts a
              where a.assessment_version_id = any(versions) and not exists (
                select 1 from auth.users where id = a.student_id and starts_with(email, '${runId}-')
              )
            ) then raise exception 'Diagnostic has attempts outside the active test run'; end if;

            delete from public.attempt_answers r using public.assessment_attempts a
              where r.attempt_id = a.id and a.assessment_version_id = any(versions);
            delete from public.attempt_topic_results r using public.assessment_attempts a
              where r.attempt_id = a.id and a.assessment_version_id = any(versions);
            delete from public.assessment_attempts where assessment_version_id = any(versions);
            delete from public.assessment_versions where id = any(versions);
            delete from public.assessments where id = '${diagnosticId}';
          end
          $fixture_diagnostic_cleanup$;
        `);
        diagnosticRemoved = true;
      } catch (error) {
        failures.push(error);
      }
    }
    if (coursesRemoved && diagnosticRemoved) {
      if (topicRequested) {
        try {
          await runFixtureSql(`delete from public.topics where id = '${topicId}' and slug = '${topicSlug}';`);
        } catch (error) {
          failures.push(error);
        }
      }
      const results = await Promise.allSettled(ids.map((id) => deleteFixtureUser(runId, id)));
      for (const result of results) if (result.status === "rejected") failures.push(result.reason);
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, `Course authoring or fixture cleanup failed for ${runId}.`);
}
