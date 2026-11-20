"use server";

import { revalidatePath } from "next/cache";
import { saveProfileName, type ProfileSaveResult } from "@/src/lib/accounts/profile";

export async function saveProfile(
  _previous: ProfileSaveResult,
  form: FormData,
): Promise<ProfileSaveResult> {
  const result = await saveProfileName(form.get("full_name"));
  if (result.status === "saved") revalidatePath("/settings/profile");
  return result;
}
