import { z } from "zod";

export const createCourseForm = z.object({
  title: z.string().trim().optional(),
  format: z.enum(["text", "video"]),
  request_key: z.uuid(),
});
