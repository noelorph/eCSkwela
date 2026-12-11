"use client";

import { useLayoutEffect } from "react";
import { restoreThemeEvent } from "./theme";

export function ThemeToggle() {
  // React can reset the document attributes when it mounts a global error boundary.
  useLayoutEffect(() => {
    if (!document.documentElement.dataset.theme) {
      window.dispatchEvent(new Event(restoreThemeEvent));
    }
  }, []);

  return (
    <button type="button" data-theme-toggle="">
      <span data-theme-label="light">Theme: Light</span>
      <span data-theme-label="dark">Theme: Dark</span>
    </button>
  );
}
