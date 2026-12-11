import type { z } from "zod";
import type { indexView, revisionView, workspaceView } from "./path-workspace.schemas";

export type PathWorkspaceIndex = z.infer<typeof indexView>;
export type PathListItem = PathWorkspaceIndex["saved"][number];
export type PathWorkspace = z.infer<typeof workspaceView>;
export type PathTurn = PathWorkspace["turns"][number];
export type PathRevisionView = z.infer<typeof revisionView>;
export type PathCourseView = PathRevisionView["courses"][number];
