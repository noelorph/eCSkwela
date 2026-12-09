import { Button } from "@/src/components/ui/button";
import { Link } from "@/src/components/ui/navigation-link";
import { StatusChip } from "@/src/components/ui/status-chip";
import text from "@/src/components/ui/text.module.css";
import { PATHS } from "@/src/config/paths";
import type { PathCourseView } from "./path-workspace.types";
import styles from "./path-workspace.module.css";

type CourseQuestion = { onWhy: (course: PathCourseView) => void; whyDisabled: boolean };

const progressText = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
} as const;

export function PathCourseDetails({ course, onWhy, whyDisabled }: CourseQuestion & { course: PathCourseView }) {
  const url = `${PATHS.STUDENT.COURSE(course.courseId)}?${new URLSearchParams({ recommendedVersion: course.courseVersionId })}`;
  return (
    <div className={styles.course}>
      <h3><Link className={text.textLink} href={url}>{course.title}</Link></h3>
      <div className={styles.tags}>
        <StatusChip tone={course.progress === "completed" ? "success" : undefined}>{progressText[course.progress]}</StatusChip>
        <StatusChip>{course.isAvailable ? "Available" : "Unavailable"}</StatusChip>
        {course.optionalPractice && <StatusChip>Optional practice</StatusChip>}
      </div>
      <p>{course.reason}</p>
      {course.prerequisites.length > 0 ? (
        <div>
          <p className={text.label}>Prerequisites</p>
          <ul className={styles.bullets}>{course.prerequisites.map((item) => (
            <li key={item.courseId}>{item.title} ({item.satisfied ? "met" : "still to complete"})</li>
          ))}</ul>
        </div>
      ) : <p className={text.meta}>No prerequisites</p>}
      <Button disabled={whyDisabled} aria-label={`Why this course? ${course.title}`} onClick={() => onWhy(course)}>
        Why this course?
      </Button>
    </div>
  );
}

export function PathCourseList({ courses, ...question }: CourseQuestion & { courses: PathCourseView[] }) {
  return (
    <ol aria-label="Course sequence" className={styles.courses}>
      {courses.map((course) => <li key={course.courseId}><PathCourseDetails course={course} {...question} /></li>)}
    </ol>
  );
}
