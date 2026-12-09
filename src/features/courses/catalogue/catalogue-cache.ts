import type { CatalogueCard, CatalogueSelection } from "./catalogue-entry";

type Entry = { revision: string; cards: CatalogueCard[] };

const entries = new Map<CatalogueSelection, Entry>();
let sessionScope: string | undefined;
let generation = 0;

export function clearCatalogueCache(): void {
  entries.clear();
  sessionScope = undefined;
  generation += 1;
}

export function readCatalogueCache(view: CatalogueSelection): { entry: Entry | undefined; generation: number } {
  return { entry: entries.get(view), generation };
}

export function storeCatalogueCache(view: CatalogueSelection, scope: string, entry: Entry): void {
  if (sessionScope !== scope) {
    clearCatalogueCache();
    sessionScope = scope;
  }
  entries.set(view, entry);
}
