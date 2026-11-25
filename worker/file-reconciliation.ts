import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../src/infrastructure/supabase/database.types.ts";

const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const cleanupBatch = z.array(z.object({ object_key: z.string().regex(new RegExp(`^(?:media|${uuid})/${uuid}$`)) })).max(20);

export async function reconcileExpiredCourseFileUploads(client: SupabaseClient<Database>): Promise<boolean> {
  const claimed = await client.rpc("claim_expired_course_file_uploads").retry(false);
  if (claimed.error) return false;
  const batch = cleanupBatch.safeParse(claimed.data);
  if (!batch.success) return false;
  if (!batch.data.length) return true;
  const removed = await client.storage.from("private-course-files").remove(batch.data.map(({ object_key }) => object_key));
  return removed.error === null;
}
