// Leave room for the React Server Action envelope below Next.js's 4 MiB limit.
export const COURSE_WORKSPACE_MAX_BYTES = 3_750_000;
export const COURSE_WORKSPACE_TOO_LARGE = "This draft is too large to save. Shorten its text and try again. Your edits are still in this tab.";

export function courseWorkspaceFitsSave(input: unknown): boolean {
  try {
    return new TextEncoder().encode(JSON.stringify(input)).byteLength <= COURSE_WORKSPACE_MAX_BYTES;
  } catch {
    return false;
  }
}
