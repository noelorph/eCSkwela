import { z } from "zod";

const applicantRole = z.enum(["student", "professor"]);

export const applicationStatusSchema = z.strictObject({
  requested_role: applicantRole,
  status: z.enum(["pending", "approved", "rejected"]),
  approved_role: applicantRole.nullable(),
  rejection_reason: z.string().nullable(),
}).refine(({ requested_role, status, approved_role, rejection_reason }) =>
  (status === "approved" ? approved_role === requested_role : approved_role === null)
  && (status === "rejected" || rejection_reason === null),
);

export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;
