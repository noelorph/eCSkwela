import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { readCoursePageAccess, type CourseRole } from "../queries/read-course-access.server";

export async function canRenderCoursePage(role: CourseRole): Promise<boolean> {
  await connection();
  const result = await readCoursePageAccess();
  if (result.status === "sign-in-required") redirect(`/sign-in?session=${result.reason}`);
  if (result.status === "denied" && result.reason === "provider-unavailable") return false;
  if (result.status !== "granted") redirect("/restricted");
  if (result.access.role !== role) redirect(`/${result.access.role}`);
  return true;
}
