import { randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { appliedSpecialisationCourses, foundationCourses } from "../fixtures/catalogue/specialisation-courses";
import { assertHostedTestReadiness, assertHostedTestConfiguration } from "./hosted-project";
import { fixtureRow } from "./student-learning-fixtures";

const courses = [...foundationCourses, ...appliedSpecialisationCourses];
const topicSlug = (key: string) => `test-catalogue-${key}`;
const titleFor = (title: string) => `[Test] ${title}`;

const savedWorkspace = z.object({
  version_id: z.uuid(),
  draft_revision: z.number().int().positive(),
  assessment_revisions: z.record(z.uuid(), z.number().int().positive()),
});
const version = z.object({
  id: z.uuid(),
  course_id: z.uuid(),
  published_at: z.string(),
});
const reviewedVersion = z.object({ id: z.uuid() });

export function specialisationCatalogueTopicsSql(): string {
  const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
  const values = courses.map(({ key, topic }) => `(${literal(topicSlug(key))}, ${literal(topic)})`);
  return `insert into public.topics (slug, name) values ${values.join(",\n")} on conflict (slug) do nothing;`;
}

export async function seedSpecialisationCatalogue(
  email: string,
  password: string,
): Promise<{ key: string; courseId: string; versionId: string }[]> {
  await assertHostedTestReadiness();
  const { origin, publishableKey } = assertHostedTestConfiguration();
  const client = createClient<Database>(origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) throw new Error("Could not sign in to the test catalogue author account.");

  const specRows = await client.from("specialisations").select("id, slug");
  const topicRows = await client.from("topics").select("id, slug").in("slug", courses.map(({ key }) => topicSlug(key)));
  const catalogue = await client.rpc("published_course_catalogue");
  if (specRows.error || topicRows.error || catalogue.error) throw new Error("Could not read the test catalogue and mappings.");

  const specs = new Map(specRows.data.map(({ id, slug }) => [slug, id]));
  const topics = new Map(topicRows.data.map(({ id, slug }) => [slug, id]));
  const knownKeys = new Set<string>();
  if (new Set(appliedSpecialisationCourses.flatMap(({ specialisations }) => specialisations)).size !== specs.size) {
    throw new Error("The test catalogue must cover every configured specialisation.");
  }
  for (const course of courses) {
    if (knownKeys.has(course.key) || course.prerequisites.some((key) => !knownKeys.has(key)) ||
        course.specialisations.some((key) => !specs.has(key)) || !topics.has(topicSlug(course.key))) {
      throw new Error(`Invalid test course links for ${course.title}.`);
    }
    knownKeys.add(course.key);
  }
  if (catalogue.data.some(({ title }) => courses.some((course) => titleFor(course.title) === title))) {
    throw new Error("The test catalogue already contains seed titles. Verify the existing seed before creating another copy.");
  }

  const published = new Map<string, { key: string; courseId: string; versionId: string }>();
  for (const course of courses) {
    try {
      const topicId = z.uuid().parse(topics.get(topicSlug(course.key)));
      const specialisationIds = course.specialisations.map((slug) => specs.get(slug));
      const prerequisiteIds = course.prerequisites.map((key) => published.get(key)?.courseId);
      const lessons = course.lessons.map((lesson, index) => ({
        id: randomUUID(),
        position: index + 1,
        title: lesson.title,
        body_markdown: lesson.body + (index === 1
          ? `\n\n## Optional free study resource\n\n[${course.resource[0]}](${course.resource[1]})`
          : ""),
        required_for_completion: true,
      }));
      const assessments = course.lessons.map((lesson, lessonIndex) => ({
        id: randomUUID(),
        changes: {
          title: `${lesson.title} — ${lessonIndex === 0 ? "Knowledge Check" : "Applied Assessment"}`,
          required_for_completion: lessonIndex === 1,
          policy: {
            version: 1,
            passing_percentage: 60,
            attempt_limit: lessonIndex === 0 ? "unlimited" : 3,
            feedback: lessonIndex === 0 ? "immediate" : "after_attempt_limit",
          },
          questions: lesson.questions.map(([prompt, answer, distractor1, distractor2, explanation], index) => {
            const choices = [answer, distractor1, distractor2];
            const correctIndex = randomInt(choices.length);
            [choices[0], choices[correctIndex]] = [choices[correctIndex], choices[0]];
            const options = choices.map((text, position) => ({ id: randomUUID(), text, position: position + 1 }));
            return {
              id: randomUUID(),
              position: index + 1,
              type: "multiple_choice",
              prompt,
              options,
              correct_option_id: options[correctIndex].id,
              explanation,
              topic_ids: [topicId],
              lesson_ids: [lessons[lessonIndex].id],
            };
          }),
        },
      }));
      const workspace = fixtureRow(await client.rpc("save_course_workspace", {
        p_request_key: randomUUID(),
        p_workspace: {
          version_id: null,
          draft_revision: null,
          format: "text",
          course: {
            title: titleFor(course.title),
            summary: course.summary,
            specialisation_ids: specialisationIds.map((id) => z.uuid().parse(id)),
            prerequisite_course_ids: prerequisiteIds.map((id) => z.uuid().parse(id)),
            topic_ids: [topicId],
            lessons,
            completion_policy: { version: 1, lesson_confirmation: "student" },
          },
          assessments: assessments.map(({ id, changes }) => ({
            id,
            changes: {
              ...changes,
              questions: changes.questions.map((question) => ({ ...question, topic_ids: [z.uuid().parse(topicId)] })),
            },
          })),
          assessment_revisions: {},
          deleted_assessment_ids: [],
        },
      }), savedWorkspace);

      const args = { p_version_id: workspace.version_id, p_expected_revision: workspace.draft_revision };
      fixtureRow(await client.rpc("review_course_draft", args), reviewedVersion);
      for (const [id, revision] of Object.entries(workspace.assessment_revisions)) {
        fixtureRow(await client.rpc("review_assessment_draft", {
          p_version_id: id, p_expected_revision: revision,
        }), reviewedVersion);
      }

      const result = fixtureRow(await client.rpc("publish_course", {
        ...args, p_expected_assessment_revisions: workspace.assessment_revisions,
      }), version);
      published.set(course.key, { key: course.key, courseId: result.course_id, versionId: result.id });
    } catch (cause) {
      throw new Error(`Catalogue seed failed for ${course.title}.`, { cause });
    }
  }

  return [...published.values()];
}
