// Renders the static mockups to PNGs in ../images.
// Run from the repository root: node design-system/ecskwela/mockup/render.mjs
// Pages use ES modules (shell.js), so they are served over a loopback HTTP server, not file://.
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = (name) => path.join(here, "..", "images", name);
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".woff2": "font/woff2" };

const server = createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
  const file = path.join(here, pathname);
  if (!file.startsWith(here)) return response.writeHead(403).end();
  try {
    const body = await readFile(file);
    response.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const page = (name, query = "") => `http://127.0.0.1:${address.port}/${name}${query}`;

const shots = [
  { file: "01-desktop-1440.png", url: page("index.html"), width: 1440, height: 900, fullPage: true },
  { file: "02-laptop-1024.png", url: page("index.html"), width: 1024, height: 768, fullPage: true },
  { file: "03-mobile-390.png", url: page("index.html"), width: 390, height: 844, fullPage: true },
  { file: "04-mobile-drawer-390.png", url: page("index.html", "?drawer=open"), width: 390, height: 844, fullPage: false },
  { file: "05-empty-desktop-1440.png", url: page("index.html", "?state=empty"), width: 1440, height: 900, fullPage: true },
  { file: "06-loading-desktop-1440.png", url: page("index.html", "?state=loading"), width: 1440, height: 900, fullPage: true },
  { file: "07-components.png", url: page("components.html"), width: 1280, height: 900, fullPage: true },
  { file: "08-patterns.png", url: page("patterns.html"), width: 1280, height: 900, fullPage: true },
  { file: "09-catalogue-1440.png", url: page("catalogue.html"), width: 1440, height: 900, fullPage: true },
  { file: "09b-catalogue-390.png", url: page("catalogue.html"), width: 390, height: 844, fullPage: true },
  { file: "10-admin-applications-1440.png", url: page("admin-applications.html"), width: 1440, height: 900, fullPage: true },
  { file: "10b-admin-applications-390.png", url: page("admin-applications.html"), width: 390, height: 844, fullPage: true },
  { file: "11-sign-in-1440.png", url: page("sign-in.html"), width: 1440, height: 900, fullPage: true },
  { file: "11b-sign-in-error-390.png", url: page("sign-in.html", "?state=error"), width: 390, height: 844, fullPage: true },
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
    const errors = [];
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.goto(shot.url, { waitUntil: "networkidle" });
    await tab.evaluate(() => document.fonts.ready);
    if (errors.length) throw new Error(`${shot.file}: ${errors.join("; ")}`);
    await tab.screenshot({ path: out(shot.file), fullPage: shot.fullPage, animations: "disabled" });
    await context.close();
    console.log(`wrote ${shot.file}`);
  }
} finally {
  await browser.close();
  server.close();
}
