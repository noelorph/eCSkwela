import "server-only";

import { readCurrentAccess, type SignInRequired } from "@/src/features/accounts/access/queries/read-current-access.server";
import { isDatabasePermissionDenied } from "@/src/infrastructure/supabase/provider-errors";
import { personalisationEntrySchema } from "../schemas/personalisation-entry.schema";

export type PersonalisationSaveResult =
  | { status: "idle" | "saved" }
  | SignInRequired
  | { status: "invalid"; field?: "text" | "topic_id"; message: string }
  | { status: "denied" | "conflict" | "unavailable"; message: string };

const denied = { status: "denied", message: "Sign in with an approved student account to edit these entries." } as const;
const conflict = { status: "conflict", message: "This entry changed. Reload Profile settings before making more changes." } as const;
const unavailable = { status: "unavailable", message: "Your change could not be confirmed. Try again." } as const;
const saved = { status: "saved" } as const;
const invalidTopic = { status: "invalid", field: "topic_id", message: "Choose a current catalogue topic or leave it blank." } as const;

export async function savePersonalisationEntry(input: unknown): Promise<PersonalisationSaveResult> {
  const validated = personalisationEntrySchema.safeParse(input);
  if (!validated.success) {
    const fields = validated.error.flatten().fieldErrors;
    if ("text" in fields && fields.text) return { status: "invalid", field: "text", message: "Enter an interest or skill." };
    if ("topic_id" in fields && fields.topic_id) return invalidTopic;
    return { status: "invalid", message: "Reload Profile settings and try again." };
  }

  try {
    const current = await readCurrentAccess();
    if (current.status === "sign-in-required") return current;
    if (current.status === "denied" && current.reason === "provider-unavailable") return unavailable;
    if (current.status !== "granted" || current.access.role !== "student") return denied;

    const { client, userId } = current.access;
    const entry = validated.data;
    const table = entry.kind === "interest" ? "student_interests" : "student_claimed_skills";
    if (entry.mode === "add") {
      const inserted = await client.from(table)
        .insert({ id: entry.id, text: entry.text, topic_id: entry.topic_id })
        .select("id").single();
      if (!inserted.error) return saved;
      if (inserted.error.code === "23503") return invalidTopic;
      if (isDatabasePermissionDenied(inserted.error, inserted.status)) return denied;
      if (inserted.error.code !== "23505") return unavailable;

      // A retry can confirm the first insert only when the owned row still matches.
      const existing = await client.from(table).select("text, topic_id")
        .eq("id", entry.id).eq("student_id", userId).maybeSingle();
      if (existing.error) return unavailable;
      return existing.data?.text === entry.text && existing.data.topic_id === entry.topic_id ? saved : conflict;
    }

    const change = entry.mode === "edit"
      ? client.from(table).update({ text: entry.text, topic_id: entry.topic_id })
      : client.from(table).delete();
    const result = await change.eq("id", entry.id).eq("student_id", userId)
      .eq("updated_at", entry.updated_at).select("id").maybeSingle();
    if (!result.error) return result.data ? saved : conflict;
    if (result.error.code === "23503") return invalidTopic;
    if (isDatabasePermissionDenied(result.error, result.status)) return denied;
  } catch {
    return unavailable;
  }

  return unavailable;
}
