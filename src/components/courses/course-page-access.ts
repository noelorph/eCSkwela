import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { readCurrentAccess } from "@/src/lib/access/require-current-access";

export async function requireCoursePageRole(role: "student" | "professor"): Promise<void> {
  await connection();
  const result = await readCurrentAccess();
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  if (result.status !== "granted") redirect("/restricted");
  if (result.access.role !== role) redirect(`/${result.access.role}`);
}
