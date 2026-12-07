// This fixed script also runs on the standalone email prompts under a CSP hash.
export const restoreThemeEvent = "ecskwela:restore-theme";

export const themeScript = `(() => {
  const key = "ecskwela-theme";
  function restore() {
    const root = document.documentElement;
    try {
      root.dataset.theme = localStorage.getItem(key) === "dark" ? "dark" : "light";
    } catch {
      root.dataset.theme ||= "light";
    }
  }
  restore();
  window.addEventListener("pageshow", restore);
  window.addEventListener("${restoreThemeEvent}", restore);
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) restore();
  });
  document.addEventListener("click", event => {
    if (!(event.target instanceof Element) || !event.target.closest("[data-theme-toggle]")) return;
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem(key, next); } catch { /* Keep the choice for this page. */ }
  });
})();`;

export const themeToggleStyles = `
html:not([data-theme]) [data-theme-toggle],
html[data-theme="dark"] [data-theme-label="light"],
html:not([data-theme="dark"]) [data-theme-label="dark"] { display: none; }
`;
