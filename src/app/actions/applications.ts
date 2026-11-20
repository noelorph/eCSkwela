"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { decideReviewApplication } from "@/src/lib/accounts/applications";

type ReviewFeedback = { status: "idle" | "invalid" | "failed"; message: string };

export async function reviewApplication(form: FormData): Promise<ReviewFeedback> {
  const result = await decideReviewApplication({
    applicationId: form.get("application_id"),
    decision: form.get("decision"),
    reason: form.get("reason"),
  });
  if (result.status === "invalid") return { status: "invalid", message: "Enter a review reason of 1 to 500 characters." };
  if (result.status !== "decided") return { status: "failed", message: "The decision could not be saved. Check your access and try again." };

  revalidatePath("/admin/applications");
  const detailPath = `/admin/applications/${result.applicationId}`;
  revalidatePath(detailPath);
  if (result.applied) redirect(`/admin/applications?decided=${result.applicationId}`);
  redirect(detailPath);
}
