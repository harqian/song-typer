import { cp, mkdir, rm, stat } from "node:fs/promises";
import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const sourceRoot = path.join(repoRoot, "src");
const distRoot = path.join(repoRoot, "dist");

async function copyIfPresent(sourcePath, destinationPath) {
  try {
    await stat(sourcePath);
  } catch {
    return;
  }

  await cp(sourcePath, destinationPath, { recursive: true });
}

await rm(distRoot, { recursive: true, force: true });
await mkdir(distRoot, { recursive: true });

await esbuild.build({
  entryPoints: {
    "background/index": path.join(sourceRoot, "background", "index.ts"),
    "content/index": path.join(sourceRoot, "content", "index.ts"),
    "popup/index": path.join(sourceRoot, "popup", "index.ts"),
    "options/index": path.join(sourceRoot, "options", "index.ts")
  },
  outdir: distRoot,
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "firefox128",
  logLevel: "info"
});

await cp(path.join(sourceRoot, "manifest.json"), path.join(distRoot, "manifest.json"));
await cp(path.join(sourceRoot, "popup", "popup.html"), path.join(distRoot, "popup.html"));
await cp(path.join(sourceRoot, "popup", "popup.css"), path.join(distRoot, "popup.css"));
await cp(path.join(sourceRoot, "options", "options.html"), path.join(distRoot, "options.html"));
await cp(path.join(sourceRoot, "options", "options.css"), path.join(distRoot, "options.css"));

await copyIfPresent(path.join(repoRoot, "assets"), path.join(distRoot, "assets"));
await copyIfPresent(path.join(sourceRoot, "icons"), path.join(distRoot, "icons"));
