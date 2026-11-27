import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PATHS, ROLE_HOME } from "@/src/config/paths";
import { readCoursePageAccess, type CourseRole } from "../queries/read-course-access.server";

export async function canRenderCoursePage(role: CourseRole): Promise<boolean> {
  await connection();
  const result = await readCoursePageAccess();
  if (result.status === "sign-in-required") redirect(`${PATHS.AUTH.SIGN_IN}?session=${result.reason}`);
  if (result.status === "denied" && result.reason === "provider-unavailable") return false;
  if (result.status !== "granted") redirect(PATHS.ACCOUNT.RESTRICTED);
  if (result.access.role !== role) redirect(ROLE_HOME[result.access.role]);
  return true;
}
