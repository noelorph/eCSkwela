import { NAVIGATION, type AppRole } from "./navigation";

/**
 * Which sidebar link to mark as current. A link matches its own path and anything nested below it,
 * except the role home, which matches only itself. Links with a query (Saved) need that query too,
 * and win over a plain link with the same path.
 */
export function currentSection(role: AppRole, pathname: string, search: string): string | null {
  const params = new URLSearchParams(search);
  const { home, links } = NAVIGATION[role];
  let best: { section: string; score: number } | null = null;

  for (const link of links) {
    const url = new URL(link.href, "http://local");
    const pathMatches = url.pathname === home
      ? pathname === home
      : pathname === url.pathname || pathname.startsWith(`${url.pathname}/`);
    if (!pathMatches) continue;
    const query = [...url.searchParams];
    if (!query.every(([key, value]) => params.get(key) === value)) continue;
    const score = url.pathname.length * 10 + query.length;
    if (!best || score > best.score) best = { section: link.section, score };
  }
  return best?.section ?? null;
}
