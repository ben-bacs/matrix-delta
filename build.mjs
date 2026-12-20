import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["web.mjs"],
  bundle: true,
  loader: { ".yml": "text" },
  minify: true,
  outfile: "dist/app.js",
});
for (const file of [
  "index.html",
  "style.css",
  "preview.png",
  "matrix-diff.html",
  "node-coverage.html",
  "guide.css",
])
  copyFileSync(file, "dist/" + file);
copyFileSync(
  ".github/workflows/try-matrix-delta.yml",
  "dist/try-matrix-delta.yml",
);
copyFileSync("node_modules/yaml/LICENSE", "dist/yaml-license.txt");
