import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const artifactsRoot = path.join(repoRoot, "web-ext-artifacts");
const archivePath = path.join(artifactsRoot, "song-typer.xpi");

await rm(artifactsRoot, { recursive: true, force: true });
await mkdir(artifactsRoot, { recursive: true });

await new Promise((resolve, reject) => {
  const zip = spawn("zip", ["-qr", archivePath, "."], {
    cwd: path.join(repoRoot, "dist"),
    stdio: "inherit"
  });

  zip.on("exit", (code) => {
    if (code === 0) {
      resolve();
      return;
    }

    reject(new Error(`zip exited with code ${code ?? "unknown"}`));
  });

  zip.on("error", reject);
});
