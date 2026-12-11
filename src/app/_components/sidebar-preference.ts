const STORAGE_KEY = "ecskwela-sidebar";
const ATTRIBUTE = "data-sidebar-collapsed";
const CHANGE_EVENT = "ecskwela:sidebar-preference";

export const DESKTOP_SIDEBAR_QUERY = "(min-width: 48rem)";

// Set the desktop width before the shell paints, including on a full reload.
export const sidebarPreferenceScript = `try {
  if (localStorage.getItem("${STORAGE_KEY}") === "collapsed") {
    document.documentElement.setAttribute("${ATTRIBUTE}", "");
  }
} catch { /* Use the default expanded sidebar. */ }`;

export function readSidebarCollapsed(): boolean {
  return document.documentElement.hasAttribute(ATTRIBUTE);
}

export function defaultSidebarCollapsed(): boolean {
  return false;
}

export function subscribeSidebarPreference(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  document.documentElement.toggleAttribute(ATTRIBUTE, collapsed);
  window.dispatchEvent(new Event(CHANGE_EVENT));
  try {
    localStorage.setItem(STORAGE_KEY, collapsed ? "collapsed" : "expanded");
  } catch {
    // Keep the preference for navigation within this document.
  }
}
