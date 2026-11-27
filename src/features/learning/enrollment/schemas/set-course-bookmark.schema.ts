import { explicitBoolean } from "@/src/features/courses/shared/schemas/course-form-fields";
import { courseReferenceSchema } from "../../shared/schemas/enrollment-reference.schema";

export const setCourseBookmarkSchema = courseReferenceSchema.extend({ saved: explicitBoolean });
