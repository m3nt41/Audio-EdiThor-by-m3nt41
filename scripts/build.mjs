import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = resolve(root, "dist");
const files = {
  "bootstrap.js": "bootstrap.js",
  "app.js": "app.js",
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
const fontFace = `@font-face {
  font-family: "Press Start 2P";
  src: url("./vendor/press-start-2p.woff2") format("woff2");
  font-style: normal;
  font-weight: 400;
  font-display: swap;
}

`;

let html = await readFile(resolve(root, "index.html"), "utf8");
let metadata = "";
const productionHost = process.env.VERCEL_ENV === "production"
  ? process.env.VERCEL_PROJECT_PRODUCTION_URL
  : undefined;
const siteUrl = process.env.SITE_URL || (productionHost && `https://${productionHost}/`);
if (siteUrl) {
  const site = new URL(siteUrl);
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
html = html.replace("<!-- production metadata -->", metadata)
  .replace('href="./licenses/CREDITOS.txt"', 'href="./vendor/creditos.txt"');

const portableFile = "portable/audioedithor.js";
const portable = await build({
  absWorkingDir: root,
  entryPoints: ["scripts/portable.js"],
  outfile: portableFile,
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  // El paquete usa initSync; la ruta automática del inicializador web no se incluye.
  logOverride: { "empty-import-meta": "silent" },
  loader: { ".wasm": "binary", ".woff2": "binary" },
  banner: { js: "/* Generado mediante npm run build. Créditos en licenses/CREDITOS.txt. */" },
  plugins: [{
    name: "portable-worker-source",
    setup(context) {
      context.onLoad({ filter: /\.js$/, namespace: "file" }, async args => {
        if (args.suffix !== "?portable") return;
        return { contents: await readFile(args.path, "utf8"), loader: "text" };
      });
    },
  }],
  write: false,
});
const bundle = portable.outputFiles[0].contents;
await mkdir(dirname(resolve(root, portableFile)), { recursive: true });
await writeFile(resolve(root, portableFile), bundle);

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
const css = fontFace + await readFile(resolve(root, "style.css"), "utf8");
await writeFile(resolve(dist, "style.css"), css);
version.update(css);

await mkdir(dirname(resolve(dist, portableFile)), { recursive: true });
await writeFile(resolve(dist, portableFile), bundle);

const worker = await readFile(resolve(root, "sw.js"), "utf8");
const cacheVersion = version.update(worker).digest("hex").slice(0, 16);
const shell = ["./", "./index.html", "./style.css", ...Object.keys(files).map(file => `./${file}`)];
await writeFile(resolve(dist, "sw.js"), worker
  .replace('"__CACHE_VERSION__"', JSON.stringify(cacheVersion))
  .replace('["__APP_SHELL__"]', JSON.stringify(shell)));
