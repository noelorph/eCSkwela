"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { PATHS, ROLE_HOME } from "@/src/config/paths";
import { readCurrentAccess } from "@/src/features/accounts/access/queries/read-current-access.server";
import { readSavedCatalogueCards } from "@/src/features/learning/enrollment/queries/list-student-saved-courses.server";
import type { CatalogueCard } from "../catalogue-entry";
import { readCatalogueCards } from "../queries/list-student-courses.server";

const inputSchema = z.object({
  view: z.enum(["enrolled", "all", "saved"]),
  revision: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

type CatalogueResponse =
  | { status: "unchanged" }
  | { status: "loaded"; revision: string; scope: string; cards: CatalogueCard[] }
  | { status: "redirect"; href: string }
  | { status: "unavailable" };

export async function loadCatalogueView(input: unknown): Promise<CatalogueResponse> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { status: "unavailable" };
  const { view, revision } = parsed.data;
  try {
    const result = await readCurrentAccess();
    if (result.status === "sign-in-required") {
      return { status: "redirect", href: `${PATHS.AUTH.SIGN_IN}?session=${result.reason}` };
    }
    if (result.status === "denied") {
      return result.reason === "provider-unavailable"
        ? { status: "unavailable" }
        : { status: "redirect", href: PATHS.ACCOUNT.RESTRICTED };
    }
    const { client, userId, role } = result.access;
    if (role !== "student") return { status: "redirect", href: ROLE_HOME[role] };

    const claims = await client.auth.getClaims();
    const sessionId = claims.data?.claims.session_id;
    if (claims.error || claims.data?.claims.sub !== userId || typeof sessionId !== "string") return { status: "unavailable" };
    const scope = createHash("sha256").update(JSON.stringify([userId, sessionId])).digest("hex");
    const read = (revisionOnly: boolean) => view === "saved"
      ? readSavedCatalogueCards(client, userId, revisionOnly)
      : readCatalogueCards(client, userId, view === "enrolled", revisionOnly);
    const fingerprint = (cards: CatalogueCard[]) => createHash("sha256").update(JSON.stringify([
      scope, view, cards.map((card) => "unavailable" in card
        ? [card.id]
        : [card.id, card.version_id, card.saved, card.enrolled]),
    ])).digest("hex");

    if (revision && fingerprint(await read(true)) === revision) return { status: "unchanged" };
    const cards = await read(false);
    return { status: "loaded", scope, revision: fingerprint(cards), cards };
  } catch {
    return { status: "unavailable" };
  }
}
