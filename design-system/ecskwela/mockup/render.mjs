// Renders the static mockup to PNGs in ../images.
// Run from the repository root: node design-system/ecskwela/mockup/render.mjs
import { chromium } from "@playwright/test";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const page = (name, query = "") => `${pathToFileURL(path.join(here, name)).href}${query}`;
const out = (name) => path.join(here, "..", "images", name);

const shots = [
  { file: "01-desktop-1440.png", url: page("index.html"), width: 1440, height: 900, fullPage: true },
  { file: "02-laptop-1024.png", url: page("index.html"), width: 1024, height: 768, fullPage: true },
  { file: "03-mobile-390.png", url: page("index.html"), width: 390, height: 844, fullPage: true },
  { file: "04-mobile-drawer-390.png", url: page("index.html", "?drawer=open"), width: 390, height: 844, fullPage: false },
  { file: "05-empty-desktop-1440.png", url: page("index.html", "?state=empty"), width: 1440, height: 900, fullPage: true },
  { file: "06-loading-desktop-1440.png", url: page("index.html", "?state=loading"), width: 1440, height: 900, fullPage: true },
  { file: "07-components.png", url: page("components.html"), width: 1280, height: 900, fullPage: true },
];

const browser = await chromium.launch();
try {
  for (const shot of shots) {
    const context = await browser.newContext({
      viewport: { width: shot.width, height: shot.height },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    });
    const tab = await context.newPage();
    await tab.goto(shot.url);
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: out(shot.file), fullPage: shot.fullPage, animations: "disabled" });
    await context.close();
    console.log(`wrote ${shot.file}`);
  }
} finally {
  await browser.close();
}
