import { z } from "zod";

export const professorCourseRosterSchema = z.array(z.object({
  enrollment_id: z.uuid(),
  full_name: z.string(),
  version_number: z.number().int().positive(),
  status: z.enum(["enrolled", "in_progress", "completed"]),
  confirmed_lessons: z.number().int().nonnegative(),
  required_lessons: z.number().int().nonnegative(),
  passed_assessments: z.number().int().nonnegative(),
  required_assessments: z.number().int().nonnegative(),
}));

export type ProfessorCourseRoster = z.infer<typeof professorCourseRosterSchema>;
