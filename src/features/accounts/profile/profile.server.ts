import "server-only";
import { isDatabasePermissionDenied, isProviderUnavailableStatus } from "@/src/features/accounts/access/provider-errors";
import { readCurrentAccess, type CurrentAccess, type SignInRequired } from "@/src/features/accounts/access/require-current-access";
import { profileNameSchema } from "./profile-schema";

type Profile = { fullName: string; email: string; role: string };

export async function readProfile(access: CurrentAccess): Promise<Profile | null> {
  const { data, error, status } = await access.client.from("profiles")
    .select("full_name").eq("id", access.userId).single();
  if (error && isDatabasePermissionDenied(error, status)) return null;
  if (error || !data?.full_name || !access.email) throw new Error("Could not load your profile.");

  return { fullName: data.full_name, email: access.email, role: access.role };
}

export type ProfileSaveResult =
  | { status: "idle" }
  | { status: "saved"; fullName: string }
  | SignInRequired
  | { status: "unavailable" }
  | { status: "invalid" | "denied"; message: string }
  | { status: "failed"; reference: string };

export async function saveProfileName(input: unknown): Promise<ProfileSaveResult> {
  const name = profileNameSchema.safeParse(input);
  if (!name.success) {
    return { status: "invalid", message: typeof input === "string"
      ? name.error.issues[0]?.message ?? "Enter your full name."
      : "Enter your full name." };
  }

  try {
    const current = await readCurrentAccess();
    const denied = { status: "denied", message: "Sign in with an approved account to edit your profile." } as const;
    if (current.status === "sign-in-required") return current;
    if (current.status === "denied" && current.reason === "provider-unavailable") return { status: "unavailable" };
    if (current.status !== "granted") return denied;
    const { access } = current;

    const { data, error, status } = await access.client.from("profiles")
      .update({ full_name: name.data }).eq("id", access.userId)
      .select("full_name").single();
    if (!error) return { status: "saved", fullName: data.full_name };
    if (isDatabasePermissionDenied(error, status)) return denied;
    if (isProviderUnavailableStatus(status)) return { status: "unavailable" };
  } catch {
    // The action exposes a safe reference instead of backend details.
  }

  const reference = crypto.randomUUID();
  console.error("Profile save failed", { reference });
  return { status: "failed", reference };
}
