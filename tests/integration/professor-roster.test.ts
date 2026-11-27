import { createClient as createApiClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { readProfessorCourseProgress } from "@/src/features/learning/progress/queries/get-professor-course-progress.server";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { createClient } from "@/src/infrastructure/supabase/server";
import { withCourseAuthoringFixtures } from "../support/course-authoring-fixtures";
import { assertHostedTestConfiguration } from "../support/hosted-project";
import { fixtureRow, publishStudentCourse } from "../support/student-learning-fixtures";

vi.mock("server-only", () => ({}));
vi.mock("@/src/infrastructure/supabase/server", () => ({ createClient: vi.fn(), hasAuthSessionCookie: async () => false }));

test("FR-LEARN-04 reads each enrolled student once when a name changes during the roster read", async () => {
  await withCourseAuthoringFixtures(async ({ runId, password, owner, createAccount }) => {
    const ana = await createAccount("roster-ana", "student");
    const mara = await createAccount("roster-mara", "student");
    const course = await publishStudentCourse(owner.client, `${runId}-Roster`);
    const enrollmentArgs = { p_course_id: course.course_id, p_expected_version_id: course.id };
    const idSchema = z.object({ id: z.uuid() });
    const anaEnrollment = fixtureRow(await ana.client.rpc("enroll_in_course", enrollmentArgs), idSchema);
    const maraEnrollment = fixtureRow(await mara.client.rpc("enroll_in_course", enrollmentArgs), idSchema);
    async function rename(student: typeof ana, fullName: string): Promise<void> {
      expect(await student.client.from("profiles").update({ full_name: fullName }).eq("id", student.id)
        .select("full_name").single()).toMatchObject({ error: null, data: { full_name: fullName } });
    }
    await rename(ana, "Ana");
    await rename(mara, "Mara");

    const { origin, publishableKey } = assertHostedTestConfiguration();
    let renamed = false;
    const limitedClient = createApiClient<Database>(origin, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        async fetch(input, init) {
          const url = new URL(input instanceof Request ? input.url : input);
          if (!/\/rest\/v1\/rpc\/professor_course_roster(?:_snapshot)?$/.test(url.pathname)) {
            return fetch(input, init);
          }
          // Limit the real API response without changing the offset, order, count, or session.
          url.searchParams.set("limit", "1");
          const response = await fetch(url, init);
          if (response.ok && !renamed) {
            await response.clone().arrayBuffer();
            renamed = true;
            await rename(ana, "Zoe");
          }
          return response;
        },
      },
    });
    expect((await limitedClient.auth.signInWithPassword({ email: owner.email, password })).error).toBeNull();
    vi.mocked(createClient).mockResolvedValue(limitedClient);

    const progress = await readProfessorCourseProgress(course.course_id);
    expect(progress?.roster.map(({ enrollment_id, full_name }) => [enrollment_id, full_name])).toEqual([
      [anaEnrollment.id, "Ana"],
      [maraEnrollment.id, "Mara"],
    ]);
    expect(progress?.counts).toEqual({ enrolled: 2, inProgress: 0, completed: 0 });
    const fresh = await readProfessorCourseProgress(course.course_id);
    expect(fresh?.roster.map(({ enrollment_id, full_name }) => [enrollment_id, full_name])).toEqual([
      [maraEnrollment.id, "Mara"],
      [anaEnrollment.id, "Zoe"],
    ]);

    await rename(ana, "Ána");
    const legacy = await owner.client.rpc("professor_course_roster", { p_course_id: course.course_id })
      .order("full_name").order("enrollment_id");
    expect(legacy.error).toBeNull();
    expect((await readProfessorCourseProgress(course.course_id))?.roster).toEqual(legacy.data);

    await rename(ana, "Mara");
    const tied = await readProfessorCourseProgress(course.course_id);
    expect(tied?.roster.map(({ enrollment_id, full_name }) => [enrollment_id, full_name])).toEqual(
      [anaEnrollment.id, maraEnrollment.id].sort().map((id) => [id, "Mara"]),
    );
  });
}, 120_000);
