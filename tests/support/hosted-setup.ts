import { z } from "zod";
import { assertHostedTestReadiness } from "./hosted-project";
import { runHostedTestSql } from "./hosted-test-sql";

const queuedJobs = z.array(z.object({ job_id: z.uuid().nullable(), msg_id: z.string() }));
const queueResult = z.union([queuedJobs, z.object({ rows: queuedJobs }).transform((result) => result.rows)]);

export default async function hostedSetup(): Promise<void> {
  await assertHostedTestReadiness();
  const stdout = await runHostedTestSql(`
    select message->>'job_id' as job_id, msg_id::text as msg_id
    from pgmq.q_authoring order by msg_id
  `, "--read-only");
  const jobs = queueResult.parse(JSON.parse(stdout));
  if (jobs.length > 0) {
    const ids = jobs.map(({ job_id, msg_id }) => job_id ?? `message ${msg_id}`);
    throw new Error(`Hosted tests require an idle authoring queue. Queued job IDs: ${ids.join(", ")}`);
  }
}
