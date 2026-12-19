import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["web.mjs"],
  bundle: true,
  minify: true,
  outfile: "dist/app.js",
});
for (const file of ["index.html", "style.css"])
  copyFileSync(file, "dist/" + file);
copyFileSync("node_modules/yaml/LICENSE", "dist/yaml-license.txt");
