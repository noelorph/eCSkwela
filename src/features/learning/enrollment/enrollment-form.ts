import { z } from "zod";

export const refreshCourse = "This course has changed. Reload the current version and try again.";

export const courseForm = z.object({ course_id: z.uuid() });

export const enrollmentForm = courseForm.extend({ enrollment_id: z.uuid() });
