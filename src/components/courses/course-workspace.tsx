import { Suspense, type ReactNode } from "react";
import "@/src/styles/phase-one.css";
import styles from "./course-workspace.module.css";

export function CourseWorkspace({ children, loading }: { children: ReactNode; loading: string }) {
  return (
    <main className={`phase-one-page ${styles.workspace}`}>
      <div className="mx-auto grid w-full max-w-[70rem] gap-5 [&_h1]:text-[1.75rem] [&_h1]:font-semibold">
        <Suspense fallback={<p role="status">{loading}</p>}>{children}</Suspense>
      </div>
    </main>
  );
}
