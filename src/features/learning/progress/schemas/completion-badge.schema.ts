import { z } from "zod";

export const badgeFields = "completion_id, course_id, course_version_id, title, completed_at";

export const badgeSchema = z.object({
  completion_id: z.uuid(),
  course_id: z.uuid(),
  course_version_id: z.uuid(),
  title: z.string(),
  completed_at: z.iso.datetime({ offset: true }),
});

export type Badge = z.infer<typeof badgeSchema>;
