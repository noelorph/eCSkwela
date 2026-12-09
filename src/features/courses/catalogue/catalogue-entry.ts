import type { StudentCourse } from "./queries/course-selection";

export type CatalogueSelection = "enrolled" | "all" | "saved";
export type CatalogueCard = StudentCourse | { id: string; unavailable: true };

export function catalogueSelection(view: string | string[] | null | undefined): CatalogueSelection {
  return view === "all" || view === "saved" ? view : "enrolled";
}
