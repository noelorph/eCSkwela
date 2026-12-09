import { z } from "zod";

const listItem = z.object({ id: z.uuid(), title: z.string(), updatedAt: z.iso.datetime({ offset: true }) });
export const conversationList = z.array(listItem);
export const indexView = z.object({ saved: z.array(listItem), latestPreview: listItem.nullable() });
export const revisionView = z.object({
  id: z.uuid(),
  explanation: z.string(),
  dispatchMode: z.enum(["live", "simulated"]).optional(),
  catalogueGaps: z.array(z.string()),
  courses: z.array(z.object({
    courseId: z.uuid(),
    courseVersionId: z.uuid(),
    title: z.string(),
    reason: z.string(),
    optionalPractice: z.boolean(),
    isAvailable: z.boolean(),
    progress: z.enum(["not_started", "in_progress", "completed"]),
    prerequisites: z.array(z.object({ courseId: z.uuid(), title: z.string(), satisfied: z.boolean() })),
  })),
  edges: z.array(z.object({ fromCourseId: z.uuid(), toCourseId: z.uuid() })),
});
export const workspaceView = z.object({
  id: z.uuid(),
  title: z.string(),
  accepted: revisionView.nullable(),
  latest: revisionView.nullable(),
  turns: z.array(z.object({
    id: z.uuid(), role: z.enum(["student", "assistant"]), text: z.string(), revisionId: z.uuid().nullable(),
  })),
  diagnosticRequired: z.boolean(),
  latestJob: z.object({
    jobId: z.uuid(),
    status: z.enum(["pending", "succeeded", "failed"]),
    message: z.string().optional(),
    requestText: z.string(),
    dispatchMode: z.enum(["live", "simulated"]).optional(),
  }).nullable(),
});

export const createInput = z.object({ requestKey: z.uuid() });
export const pathInput = z.object({ pathId: z.uuid() });
export const turnInput = pathInput.extend({
  requestKey: z.uuid(), text: z.string().trim().min(1).max(2000),
  displayedRevisionId: z.uuid().nullable(), courseId: z.uuid().nullable(), retryJobId: z.uuid().optional(),
});
export const startConversationInput = turnInput.pick({ requestKey: true, text: true }).extend({ createRequestKey: z.uuid() });
export const acceptInput = pathInput.extend({
  revisionId: z.uuid(), expectedAcceptedRevisionId: z.uuid().nullable(),
});
export const jobInput = pathInput.extend({ jobId: z.uuid() });
