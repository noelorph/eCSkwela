import "server-only";
import { requireCurrentAccess, type CurrentAccess } from "@/src/lib/access/require-current-access";
import { profileNameSchema } from "@/src/lib/validation/profile";

type Profile = { fullName: string; email: string; role: string };

export async function readProfile(access: CurrentAccess): Promise<Profile> {
  const { data, error } = await access.client.from("profiles")
    .select("full_name").eq("id", access.userId).single();
  if (error || !data?.full_name || !access.email) throw new Error("Could not load your profile.");

  return { fullName: data.full_name, email: access.email, role: access.role };
}

export type ProfileSaveResult =
  | { status: "idle" }
  | { status: "saved"; fullName: string }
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
    const access = await requireCurrentAccess();
    if (!access) return { status: "denied", message: "Sign in with an approved account to edit your profile." };

    const { data, error } = await access.client.from("profiles")
      .update({ full_name: name.data }).eq("id", access.userId)
      .select("full_name").single();
    if (!error) return { status: "saved", fullName: data.full_name };
  } catch {
    // The action exposes a safe reference instead of backend details.
  }

  const reference = crypto.randomUUID();
  console.error("Profile save failed", { reference });
  return { status: "failed", reference };
}
