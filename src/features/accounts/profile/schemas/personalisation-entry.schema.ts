import { z } from "zod";

const kind = z.enum(["interest", "claimed_skill"]);
export type PersonalisationKind = z.infer<typeof kind>;

const identity = { kind, id: z.uuid() };
const revision = z.iso.datetime({ offset: true });
const fields = {
  text: z.string().trim().min(1, "Enter an interest or skill."),
  topic_id: z.union([z.uuid(), z.literal("")]).transform((value) => value || null),
};

export const personalisationEntrySchema = z.discriminatedUnion("mode", [
  z.object({ ...identity, ...fields, mode: z.literal("add") }),
  z.object({ ...identity, ...fields, mode: z.literal("edit"), updated_at: revision }),
  z.object({ ...identity, mode: z.literal("remove"), updated_at: revision }),
]);
