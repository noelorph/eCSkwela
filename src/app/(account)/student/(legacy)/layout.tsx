import { CourseWorkspace } from "@/src/app/_components/course-workspace";

export default function StudentLayout({ children }: LayoutProps<"/student">) {
  return <CourseWorkspace loading="Checking account access…">{children}</CourseWorkspace>;
}
