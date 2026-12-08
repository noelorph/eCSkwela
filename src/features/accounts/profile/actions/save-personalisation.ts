"use server";

import { refresh } from "next/cache";
import { savePersonalisationEntry, type PersonalisationSaveResult } from "../mutations/save-personalisation-entry.server";

export async function savePersonalisation(
  _previous: PersonalisationSaveResult,
  form: FormData,
): Promise<PersonalisationSaveResult> {
  const result = await savePersonalisationEntry({
    mode: form.get("remove") === "true" ? "remove" : form.get("mode"),
    kind: form.get("kind"),
    id: form.get("id"),
    text: form.get("text"),
    topic_id: form.get("topic_id"),
    updated_at: form.get("updated_at"),
  });
  if (result.status === "saved") refresh();
  return result;
}
