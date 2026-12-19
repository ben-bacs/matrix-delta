import { addedMatrix } from "./added.mjs";
import { run } from "./command.mjs";
import { appendFileSync } from "node:fs";
const input = (key) => process.env["INPUT_" + key.toUpperCase()]?.trim();
try {
  const args = [input("before"), input("after")];
  if (args.some((x) => !x || x.startsWith("--")))
    throw Error("Provide before and after file paths");
  for (const name of [
    "job",
    "before-context",
    "after-context",
    "max-jobs",
    "require",
  ]) {
    const value = input(name);
    if (value) {
      if (value.startsWith("--")) throw Error("Invalid " + name);
      args.push("--" + name, value);
    }
  }
  const guard = input("fail-on-removal") || "false";
  if (!["true", "false"].includes(guard))
    throw Error("fail-on-removal must be true or false");
  if (guard === "true") args.push("--fail-on-removal");
  const emit = input("emit-added-matrix") || "false";
  if (!["true", "false"].includes(emit))
    throw Error("emit-added-matrix must be true or false");
  run([...args, "--format", "markdown"], (report, counts, rows) => {
    if (emit === "true")
      appendFileSync(
        process.env.GITHUB_OUTPUT,
        "added-matrix=" + JSON.stringify(addedMatrix(rows)) + "\n",
      );
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + "\n");
    for (const [k, n] of Object.entries(counts))
      appendFileSync(process.env.GITHUB_OUTPUT, k + "=" + n + "\n");
    console.log("Matrix Delta", counts);
  });
} catch (error) {
  console.error(
    "Matrix Delta input error: " +
      error.message.replace(/[\r\n]+/g, " ").replaceAll("::", ": :"),
  );
  process.exitCode = 2;
}
