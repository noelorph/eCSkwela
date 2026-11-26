import { createClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import type { Database } from "@/src/infrastructure/supabase/database.types";
import { readQuestions } from "../get-assessment-questions.server";

vi.mock("server-only", () => ({}));

test("NFR-SEC-04 reads student questions and options without requesting answer keys", async () => {
  const versionId = "e21280dd-1234-4567-8abc-123456789abc";
  const question = {
    id: "cdb59251-12cd-4c1b-8fdb-9c297a131c9b",
    position: 1,
    prompt: "Is SQL a query language?",
    type: "true_false",
  };
  const options = [
    { id: "ab3de51c-e951-4e60-a51e-cd0ee7ef9f1d", position: 1, text: "True" },
    { id: "055f91ed-6549-4e46-81aa-bd55bd31552a", position: 2, text: "False" },
  ];
  const selections = new Map<string, string | null>();
  const client = createClient<Database>("https://assessment.test", "test-key", {
    accessToken: async () => null,
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        selections.set(url.pathname, url.searchParams.get("select"));
        if (url.pathname === "/rest/v1/questions" &&
            url.searchParams.get("assessment_version_id") === `eq.${versionId}`) {
          return Response.json([question], { headers: { "content-range": "0-0/1" } });
        }
        if (url.pathname === "/rest/v1/question_options" &&
            url.searchParams.get("question.assessment_version_id") === `eq.${versionId}`) {
          const rows = options.map((option) => ({
            ...option, question_id: question.id, question: { assessment_version_id: versionId },
          }));
          return Response.json(rows, { headers: { "content-range": "0-1/2" } });
        }
        throw new Error(`Unexpected request: ${url.pathname}`);
      },
    },
  });

  await expect(readQuestions(client, versionId)).resolves.toStrictEqual([{ ...question, options }]);
  expect(selections).toEqual(new Map([
    ["/rest/v1/questions", "id,position,prompt,type"],
    ["/rest/v1/question_options", "id,question_id,position,text,question:questions!inner(assessment_version_id)"],
  ]));
});
