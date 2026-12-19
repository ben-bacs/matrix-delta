import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { expand, compare } from "./matrix.mjs";

function load(path, job) {
  try {
    const source = readFileSync(path, "utf8");
    if (!job) return expand(source);
    const workflow = parse(source, {
      maxAliasCount: 0,
      stringKeys: true,
      prettyErrors: false,
    });
    if (!workflow?.jobs || !Object.hasOwn(workflow.jobs, job))
      throw Error("Job not found");
    const matrix = workflow.jobs[job]?.strategy?.matrix;
    if (matrix == null) throw Error("Missing strategy.matrix");
    return expand(JSON.stringify(matrix));
  } catch (error) {
    throw Error(
      path + (job ? " (job " + job + ")" : "") + ": " + error.message,
    );
  }
}

try {
  const args = process.argv.slice(2),
    paths = [];
  let job,
    guard = false;
  const usage =
    "Usage: node cli.mjs before.yml after.yml [--job NAME] [--fail-on-removal]";
  while (args.length) {
    const arg = args.shift();
    if (arg === "--job" && !job) {
      job = args.shift();
      if (!job || !/^[a-zA-Z_][\w-]*$/.test(job)) throw Error(usage);
    } else if (arg === "--fail-on-removal" && !guard) guard = true;
    else if (arg.startsWith("--")) throw Error(usage);
    else paths.push(arg);
  }
  if (paths.length !== 2) throw Error(usage);
  const diff = compare(...paths.map((path) => load(path, job)));
  console.log(JSON.stringify(diff, null, 2));
  if (guard && diff.removed.length) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
