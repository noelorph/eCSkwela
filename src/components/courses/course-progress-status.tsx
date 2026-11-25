export function CourseProgressStatus({ completed, started }: { completed: boolean; started: boolean }) {
  const label = completed ? "Course complete" : started ? "Course in progress" : "Enrolled";
  return <p className="text-sm text-slate-600">{label}</p>;
}
