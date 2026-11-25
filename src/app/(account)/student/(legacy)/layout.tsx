import { CourseWorkspace } from "@/src/components/courses/course-workspace";

export default function StudentLayout({ children }: LayoutProps<"/student">) {
  return <CourseWorkspace loading="Checking account access…">{children}</CourseWorkspace>;
}
