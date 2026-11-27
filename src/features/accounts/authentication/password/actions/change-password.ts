"use server";

import { redirect } from "next/navigation";
import { changeAccountPassword, type ChangePasswordResult } from "../mutations/change-account-password.server";

export async function changePassword(_previous: ChangePasswordResult, form: FormData): Promise<ChangePasswordResult> {
  const result = await changeAccountPassword({
    currentPassword: form.get("current_password"),
    password: form.get("password"),
    confirmation: form.get("confirmation"),
  });
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  return result;
}
