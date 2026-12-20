import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
import "./build.mjs";
mkdirSync("portable", { recursive: true });
for (const file of [
  "dist/index.html",
  "dist/try-matrix-delta.yml",
  "dist/style.css",
  "dist/app.js",
  "dist/preview.png",
  "dist/matrix-diff.html",
  "dist/node-coverage.html",
  "dist/guide.css",
  "dist/yaml-license.txt",
  "LICENSE",
  "before.yml",
  "required.yml",
  "after.yml",
  "dynamic.yml",
  "old.json",
  "new.json",
  "START.txt",
]) {
  copyFileSync(file, "portable/" + file.split("/").pop());
}
await build({
  entryPoints: ["cli.mjs"],
  platform: "node",
  bundle: true,
  outfile: "portable/matrix-delta.cjs",
});
