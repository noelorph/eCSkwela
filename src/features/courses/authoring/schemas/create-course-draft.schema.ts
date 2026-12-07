import { z } from "zod";

export const createCourseForm = z.object({
  title: z.string().trim().min(1, "Enter a working title."),
  format: z.enum(["text", "video"]),
  request_key: z.uuid(),
});
