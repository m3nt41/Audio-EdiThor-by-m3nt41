import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = resolve(root, "dist");
const files = {
  "app.js": "app.js",
  "style.css": "style.css",
  "favicon.svg": "favicon.svg",
  "favicon.ico": "favicon.ico",
  "manifest.webmanifest": "manifest.webmanifest",
  "icons/icon-192.png": "icons/icon-192.png",
  "icons/icon-512.png": "icons/icon-512.png",
  "og-image.png": "og-image.png",
  "mp3-worker.js": "mp3-worker.js",
  "pkg/audio_edithor.js": "pkg/audio_edithor.js",
  "pkg/audio_edithor_bg.wasm": "pkg/audio_edithor_bg.wasm",
  "vendor/lame.all.js": "node_modules/lamejs/lame.all.js",
  "vendor/lame.LICENSE.txt": "node_modules/lamejs/LICENSE",
  "vendor/LGPL-3.0-only.txt": "licenses/LGPL-3.0-only.txt",
  "vendor/creditos.txt": "licenses/CREDITOS.txt",
  "vendor/press-start-2p.woff2": "node_modules/@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2",
  "vendor/font.LICENSE.txt": "node_modules/@fontsource/press-start-2p/LICENSE",
};

let html = await readFile(resolve(root, "index.html"), "utf8");
let metadata = "";
if (process.env.SITE_URL) {
  const site = new URL(process.env.SITE_URL);
  if (site.protocol !== "https:" || site.href !== `${site.origin}/`) {
    throw new Error("SITE_URL debe ser la raíz de un dominio HTTPS.");
  }
  metadata = [
    `<link rel="canonical" href="${site.href}">`,
    `<meta property="og:url" content="${site.href}">`,
    `<meta property="og:image" content="${new URL("og-image.png", site)}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="AudioEdiThor y una nota musical en pixel art">',
    '<meta name="twitter:card" content="summary_large_image">',
  ].join("\n  ");
}
html = html.replace("<!-- production metadata -->", metadata);

// El único directorio de salida se resuelve a partir de la raíz de este proyecto.
if (dirname(dist) !== resolve(root)) throw new Error("Directorio de salida inválido.");
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const version = createHash("sha256").update(html);
for (const [destination, source] of Object.entries(files)) {
  const target = resolve(dist, destination);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(resolve(root, source), target);
  version.update(await readFile(target));
}
await writeFile(resolve(dist, "index.html"), html);

const worker = await readFile(resolve(root, "sw.js"), "utf8");
const cacheVersion = version.update(worker).digest("hex").slice(0, 16);
const shell = ["./", "./index.html", ...Object.keys(files).map(file => `./${file}`)];
await writeFile(resolve(dist, "sw.js"), worker
  .replace('"__CACHE_VERSION__"', JSON.stringify(cacheVersion))
  .replace('["__APP_SHELL__"]', JSON.stringify(shell)));
