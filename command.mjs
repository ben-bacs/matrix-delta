import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { expand, compare, coverage, coverageReport } from "./matrix.mjs";

import { snapshot } from "./resolve.mjs";
function load(path, job, contextFile) {
  try {
    const source = readFileSync(path, "utf8");
    const context = contextFile
      ? snapshot(readFileSync(contextFile, "utf8"))
      : {};
    if (!job) return expand(source, context);
    const workflow = parse(source, {
      maxAliasCount: 0,
      stringKeys: true,
      prettyErrors: false,
    });
    if (!workflow?.jobs || !Object.hasOwn(workflow.jobs, job))
      throw Error("Job not found");
    const matrix = workflow.jobs[job]?.strategy?.matrix;
    if (matrix == null) throw Error("Missing strategy.matrix");
    return expand(JSON.stringify(matrix), context);
  } catch (error) {
    throw Error(
      path + (job ? " (job " + job + ")" : "") + ": " + error.message,
    );
  }
}

export function run(args, write = (message) => console.log(message)) {
  const paths = [];
  const contexts = {};
  let limit, format;
  let job,
    guard = false;
  const usage =
    "Usage: node cli.mjs before.yml after.yml [--job NAME] [--before-context FILE] [--after-context FILE] [--require FILE] [--max-jobs N] [--format json|markdown] [--fail-on-removal]";
  while (args.length) {
    const arg = args.shift();
    if (arg === "--help" && process.argv.length === 3) {
      console.log(usage);
      process.exit(0);
    }
    if (arg === "--max-jobs" && limit === undefined) {
      const n = args.shift();
      if (!/^(0|[1-9]\d*)$/.test(n) || !Number.isSafeInteger(Number(n)))
        throw Error(usage);
      limit = Number(n);
    } else if (arg === "--format" && !format) {
      format = args.shift();
      if (!["json", "markdown"].includes(format)) throw Error(usage);
    } else if (
      ["--before-context", "--after-context", "--require"].includes(arg)
    ) {
      if (contexts[arg] || !args.length || args[0].startsWith("--"))
        throw Error(usage);
      contexts[arg] = args.shift();
    } else if (arg === "--job" && !job) {
      job = args.shift();
      if (!job || !/^[a-zA-Z_][\w-]*$/.test(job)) throw Error(usage);
    } else if (arg === "--fail-on-removal" && !guard) guard = true;
    else if (arg.startsWith("--")) throw Error(usage);
    else paths.push(arg);
  }
  if (paths.length !== 2) throw Error(usage);
  const diff = compare(
    ...paths.map((path, i) =>
      load(path, job, contexts[i ? "--after-context" : "--before-context"]),
    ),
  );
  const after = diff.added.length + diff.unchanged.length;
  const before = diff.removed.length + diff.unchanged.length;
  const problems = [];
  const file = contexts["--require"];
  if (file !== undefined) {
    try {
      diff.coverage = coverage(
        [...diff.added, ...diff.unchanged],
        readFileSync(file, "utf8"),
      );
    } catch (error) {
      throw Error("Requirements " + file + " — " + error.message);
    }
    if (diff.coverage.missing.length)
      problems.push(
        diff.coverage.missing.length + " required configurations missing",
      );
  }
  if (guard && diff.removed.length)
    problems.push(diff.removed.length + " configurations removed");
  if (after > limit)
    problems.push(after + " jobs exceed the budget of " + limit);
  if (format === "markdown") {
    const lines = [
      "### CI matrix",
      "",
      before +
        " → " +
        after +
        " jobs · " +
        diff.added.length +
        " added · " +
        diff.removed.length +
        " removed · " +
        diff.unchanged.length +
        " unchanged",
      "",
    ];
    if (diff.coverage) lines.push(coverageReport(diff.coverage), "");
    if (after > 256)
      lines.push("Proposed matrix exceeds the GitHub limit of 256 jobs.", "");
    if (problems.length)
      lines.push("**Check failed** — " + problems.join(", "), "");
    let count = 0,
      remaining = 32000;
    outer: for (const kind of ["removed", "added"]) {
      for (const row of diff[kind]) {
        const line = "    " + kind + " " + JSON.stringify(row);
        remaining -= line.length;
        if (count >= 50 || remaining < 0) break outer;
        lines.push(line);
        count++;
      }
    }
    if (count < diff.added.length + diff.removed.length)
      lines.push("", "Summary truncated. Use JSON for all changes.");
    write(
      lines.join("\n"),
      {
        before,
        after,
        added: diff.added.length,
        removed: diff.removed.length,
        unchanged: diff.unchanged.length,
        ...(diff.coverage ? { missing: diff.coverage.missing.length } : {}),
      },
      diff.added,
    );
  } else console.log(JSON.stringify(diff, null, 2));
  if (problems.length) {
    console.error(problems.join(", "));
    process.exitCode = 1;
  }
}
