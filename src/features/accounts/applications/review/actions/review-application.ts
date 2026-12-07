"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PATHS } from "@/src/config/paths";
import { decideReviewApplication } from "../mutations/decide-review-application.server";

type ReviewFeedback = { status: "idle" | "invalid" | "failed" | "unconfirmed"; message: string };

export async function reviewApplication(form: FormData): Promise<ReviewFeedback> {
  const result = await decideReviewApplication({
    applicationId: form.get("application_id"),
    decision: form.get("decision"),
    reason: form.get("reason"),
  });
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  if (result.status === "invalid") return { status: "invalid", message: "Enter a review reason of 1 to 500 characters." };
  if (result.status === "unavailable") {
    return { status: "failed", message: "Application review is temporarily unavailable. Try again in a moment." };
  }
  if (result.status === "unconfirmed") {
    return { status: "unconfirmed", message: "The decision could not be confirmed. Refresh this application to check its status before trying again." };
  }
  if (result.status === "denied") return { status: "failed", message: "You do not have access to save this decision." };
  if (result.status !== "decided") return { status: "failed", message: "The decision could not be saved. Check your access and try again." };

  revalidatePath(PATHS.ADMIN.APPLICATIONS);
  const detailPath = PATHS.ADMIN.APPLICATION(result.applicationId);
  revalidatePath(detailPath);
  if (result.applied) redirect(`${PATHS.ADMIN.APPLICATIONS}?decided=${result.applicationId}`);
  redirect(detailPath);
}
