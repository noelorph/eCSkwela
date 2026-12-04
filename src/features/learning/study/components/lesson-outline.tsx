import { Link } from "@/src/components/ui/navigation-link";
import { PATHS } from "@/src/config/paths";
import { Icon } from "@/src/components/ui/icon";
import styles from "./lesson-study.module.css";

type OutlineLesson = { id: string; title: string | null; confirmed: boolean };

/** Every lesson in course order. The open lesson is the current page. */
export function LessonOutline({ lessons, currentId, courseId }: {
  lessons: ReadonlyArray<OutlineLesson>;
  currentId: string;
  courseId: string;
}) {
  const learnPath = PATHS.STUDENT.COURSE_LEARN(courseId);
  return (
    <nav aria-label="Lesson outline" className={styles.outline}>
      <h2 className={styles.outlineHeading}>Course outline</h2>
      <ol>
        {lessons.map((lesson, index) => (
          <li key={lesson.id} data-done={lesson.confirmed ? "" : undefined}>
            <Link href={`${learnPath}?lesson=${lesson.id}`} aria-current={lesson.id === currentId ? "page" : undefined}>
              <span className={styles.mark} aria-hidden="true">
                {lesson.confirmed ? <Icon name="check" size={16} /> : String(index + 1).padStart(2, "0")}
              </span>
              {lesson.title ?? "Untitled lesson"}
              {lesson.confirmed && <span className="sr-only"> Complete</span>}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
