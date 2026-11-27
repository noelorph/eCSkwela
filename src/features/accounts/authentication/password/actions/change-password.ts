"use server";

import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { changeAccountPassword, type ChangePasswordResult } from "../mutations/change-account-password.server";

export async function changePassword(_previous: ChangePasswordResult, form: FormData): Promise<ChangePasswordResult> {
  const result = await changeAccountPassword({
    currentPassword: form.get("current_password"),
    password: form.get("password"),
    confirmation: form.get("confirmation"),
  });
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  return result;
}
