import { readFileSync } from "node:fs";
import { expand, compare } from "./matrix.mjs";
try {
  const [a, b, flag, ...rest] = process.argv.slice(2);
  if (!b || rest.length || (flag && flag !== "--fail-on-removal"))
    throw Error("Usage: node cli.mjs before.yml after.yml [--fail-on-removal]");
  const diff = compare(
    ...[a, b].map((path) => expand(readFileSync(path, "utf8"))),
  );
  console.log(JSON.stringify(diff, null, 2));
  if (flag && diff.removed.length) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
