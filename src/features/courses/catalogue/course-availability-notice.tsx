import type { Tables } from "@/src/infrastructure/supabase/database.types";

export function CourseAvailabilityNotice({ availability }: { availability: Tables<"courses">["availability"] }) {
  if (availability !== "archived" && availability !== "unpublished") return null;

  const message = availability === "archived"
    ? "Archived. New enrollments are closed. You can continue learning in your enrolled version."
    : "Study is paused for this course. Your enrollment and learning records are saved.";
  return <p className="phase-one-notice" data-tone="warning">{message}</p>;
}
