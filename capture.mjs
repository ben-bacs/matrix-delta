import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const id = process.argv[2];
if (!/^\d+$/.test(id)) throw Error("Provide a GitHub Actions run ID");
const view = (...args) =>
  execFileSync("gh", ["run", "view", id, ...args], { encoding: "utf8" });
const { url, conclusion, workflowName } = JSON.parse(
  view("--json", "url,conclusion,workflowName"),
);
if (conclusion !== "success" || workflowName !== "Matrix observations")
  throw Error("Expected successful Matrix observations run");
const rows = { standalone: [], restore: [], overlay: [] };
for (const [, key, row] of view("--log").matchAll(
  /OBSERVED (standalone|restore|overlay) (\{[^\r\n]+\})/g,
))
  rows[key].push(JSON.parse(row));
for (const [key, list] of Object.entries(rows)) {
  if (list.length !== (key === "restore" ? 3 : 2))
    throw Error("Unexpected observation count for " + key);
  list.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
writeFileSync("observed.json", JSON.stringify({ url, rows }, null, 2) + "\n");
