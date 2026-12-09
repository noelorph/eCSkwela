import "server-only";
import { z } from "zod";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { createPrivilegedClient } from "@/src/infrastructure/supabase/privileged";
import type { Json } from "@/src/infrastructure/supabase/database.types";
import { isAuthProviderUnavailable } from "@/src/infrastructure/supabase/provider-errors";
import { acceptInput, conversationList, createInput, indexView, jobInput, pathInput, turnInput, workspaceView } from "./path-workspace.schemas";
import type { PathListItem, PathWorkspace, PathWorkspaceIndex } from "./path-workspace.types";

type ReadResult<T> = { status: "ready"; value: T } | { status: "access_denied" | "not_found" | "unavailable" };
const readFailure = z.object({ status: z.enum(["access_denied", "not_found", "unavailable"]) });
const sessionSchema = z.object({ sub: z.uuid(), session_id: z.uuid() });
const indexResult = z.union([z.object({ status: z.literal("ready"), value: indexView }), readFailure]);
const conversationResult = z.union([z.object({ status: z.literal("ready"), value: conversationList }), readFailure]);
const workspaceResult = z.union([z.object({ status: z.literal("ready"), value: workspaceView }), readFailure]);
const common = ["access_denied", "not_found", "unavailable"] as const;
const createResult = z.union([
  z.object({ status: z.literal("created"), pathId: z.uuid() }),
  z.object({ status: z.enum(["conflict", "invalid", "access_denied", "unavailable"]), message: z.string().optional() }),
]);
const turnResult = z.union([
  z.object({ status: z.literal("queued"), jobId: z.uuid() }),
  z.object({ status: z.enum(["answered", "diagnostic_required", "conflict", "invalid", ...common]), message: z.string().optional() }),
]);
const acceptResult = z.object({ status: z.enum(["accepted", "stale", "conflict", "invalid", ...common]), message: z.string().optional() });
const deleteResult = z.object({ status: z.enum(["deleted", "invalid", ...common]), message: z.string().optional() });
const jobResult = z.object({
  status: z.enum(["pending", "succeeded", "failed", ...common]),
  message: z.string().optional(), dispatchMode: z.enum(["live", "simulated"]).optional(),
});

async function operate<T>(
  operation: string, input: Json, schema: z.ZodType<T>,
): Promise<T | { status: "access_denied" | "unavailable" }> {
  try {
    const current = await readCurrentAccess();
    if (current.status === "denied" && current.reason === "provider-unavailable") return { status: "unavailable" };
    if (current.status !== "granted" || current.access.role !== "student") return { status: "access_denied" };
    const claims = await current.access.client.auth.getClaims();
    if (isAuthProviderUnavailable(claims.error)) return { status: "unavailable" };
    const session = sessionSchema.safeParse(claims.data?.claims);
    if (claims.error || !session.success || session.data.sub !== current.access.userId) return { status: "access_denied" };

    const client = createPrivilegedClient();
    const identity = { p_student_id: session.data.sub, p_session_id: session.data.session_id };
    const { data, error } = await (operation === "conversations"
      ? client.rpc("list_path_conversations", identity)
      : client.rpc("operate_path_workspace", { ...identity, p_operation: operation, p_input: input }));
    if (error) return { status: "unavailable" };
    const result = schema.safeParse(data);
    return result.success ? result.data : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}

export async function readPathWorkspaceIndex(): Promise<ReadResult<PathWorkspaceIndex>> {
  return operate("index", {}, indexResult);
}

export async function readPathConversations(): Promise<ReadResult<PathListItem[]>> {
  return operate("conversations", {}, conversationResult);
}

export async function readPathWorkspace(pathId: string): Promise<ReadResult<PathWorkspace>> {
  const input = pathInput.safeParse({ pathId });
  return input.success ? operate("read", input.data, workspaceResult) : { status: "not_found" };
}

export async function readRecommendationJob(pathId: string, jobId: string): Promise<z.infer<typeof jobResult>> {
  const input = jobInput.safeParse({ pathId, jobId });
  return input.success ? operate("job", input.data, jobResult) : { status: "not_found" };
}

export async function createLearningPath(rawInput: unknown): Promise<z.infer<typeof createResult>> {
  const input = createInput.safeParse(rawInput);
  return input.success ? operate("create", input.data, createResult) : { status: "invalid" };
}

export async function submitPathTurn(rawInput: unknown): Promise<z.infer<typeof turnResult>> {
  const input = turnInput.safeParse(rawInput);
  return input.success ? operate("turn", input.data, turnResult) : { status: "invalid" };
}

export async function acceptPathRevision(rawInput: unknown): Promise<z.infer<typeof acceptResult>> {
  const input = acceptInput.safeParse(rawInput);
  return input.success ? operate("accept", input.data, acceptResult) : { status: "invalid" };
}

export async function deleteLearningPath(rawInput: unknown): Promise<z.infer<typeof deleteResult>> {
  const input = pathInput.safeParse(rawInput);
  return input.success ? operate("delete", input.data, deleteResult) : { status: "invalid" };
}
