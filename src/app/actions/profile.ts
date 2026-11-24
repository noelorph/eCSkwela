"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saveProfileName, type ProfileSaveResult } from "@/src/lib/accounts/profile";

export async function saveProfile(
  _previous: ProfileSaveResult,
  form: FormData,
): Promise<ProfileSaveResult> {
  const result = await saveProfileName(form.get("full_name"));
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  if (result.status === "saved") revalidatePath("/settings/profile");
  return result;
}
