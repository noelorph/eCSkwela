import "server-only";

import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { readAllCourseData } from "@/src/features/courses/shared/queries/course-reads.server";

export type PersonalisationEntry = {
  id: string;
  text: string;
  topic_id: string | null;
  updated_at: string;
};

export type PersonalisationTopic = { id: string; name: string };

export type PersonalisationLists = {
  interests: PersonalisationEntry[];
  claimedSkills: PersonalisationEntry[];
  topics: PersonalisationTopic[];
};

type PersonalisationReadResult =
  | { status: "read"; lists: PersonalisationLists }
  | { status: "denied" | "unavailable" };

export async function readPersonalisation(): Promise<PersonalisationReadResult> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") return { status: "unavailable" };
    if (current.status !== "granted" || current.access.role !== "student") return { status: "denied" };

    const { client, userId } = current.access;
    const fields = "id, text, topic_id, updated_at";
    const [interests, claimedSkills, topics] = await Promise.all([
      readAllCourseData<PersonalisationEntry>((first, last) => client.from("student_interests").select(fields, { count: "exact" })
        .eq("student_id", userId).order("id").range(first, last)),
      readAllCourseData<PersonalisationEntry>((first, last) => client.from("student_claimed_skills").select(fields, { count: "exact" })
        .eq("student_id", userId).order("id").range(first, last)),
      readAllCourseData<PersonalisationTopic>((first, last) => client.from("topics").select("id, name", { count: "exact" })
        .order("name").order("id").range(first, last)),
    ]);

    return { status: "read", lists: { interests, claimedSkills, topics } };
  } catch {
    return { status: "unavailable" };
  }
}
