import { CourseWorkspace } from "@/src/components/courses/course-workspace";

export default function ProfessorLayout({ children }: LayoutProps<"/professor">) {
  return <CourseWorkspace loading="Loading professor workspace…">{children}</CourseWorkspace>;
}
