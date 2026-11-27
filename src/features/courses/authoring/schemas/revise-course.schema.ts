import { z } from "zod";

export const revisionForm = z.object({
  course_id: z.uuid(),
  published_version_id: z.uuid(),
});
