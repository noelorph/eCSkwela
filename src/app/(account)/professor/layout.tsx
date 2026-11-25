import { CourseWorkspace } from "@/src/app/_components/course-workspace";

export default function ProfessorLayout({ children }: LayoutProps<"/professor">) {
  return <CourseWorkspace loading="Loading professor workspace…">{children}</CourseWorkspace>;
}
