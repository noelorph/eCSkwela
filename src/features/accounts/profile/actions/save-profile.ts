"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { saveProfileName, type ProfileSaveResult } from "../mutations/save-profile-name.server";

export async function saveProfile(
  _previous: ProfileSaveResult,
  form: FormData,
): Promise<ProfileSaveResult> {
  const result = await saveProfileName(form.get("full_name"));
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  if (result.status === "saved") revalidatePath(PATHS.SETTINGS.PROFILE);
  return result;
}
