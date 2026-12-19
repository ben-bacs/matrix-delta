import { expand } from "./matrix.mjs";
import { snapshot } from "./resolve.mjs";
import { spawnSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
const run = (expr, inputs) => expand("${{ " + expr + " }}", { inputs });
test("whole matrix from JSON", () =>
  assert.deepEqual(
    run("fromJSON(inputs.plan)", { plan: '{"include":[{"version":2}]}' }),
    [{ version: 2 }],
  ));
test("typed context and scalar rule", () =>
  assert.deepEqual(
    expand(
      "x: ${{ github.event.versions }}\ninclude:\n - debug: ${{ inputs.debug }}",
      { github: { event: { versions: [1] } }, inputs: { debug: false } },
    ),
    [{ x: 1, debug: false }],
  ));
test("untrusted strings remain data", () =>
  assert.deepEqual(
    expand("x: ${{ inputs.x }}", { inputs: { x: ["${{ inputs.bad }}"] } }),
    [{ x: "${{ inputs.bad }}" }],
  ));
test("reject invalid JSON and inherited properties", () => {
  for (const value of ["[]", "bad", "null"])
    assert.throws(() => snapshot(value));
  assert.throws(() => run("inputs.constructor", {}), /Missing/);
  assert.throws(() => run("fromJSON(inputs.x)", { x: "no" }), /Invalid JSON/);
  for (const expr of ["inputs.x || true", "secrets.key", "join(inputs.x)"])
    assert.throws(() => run(expr, {}), /Resolve/);
  assert.throws(() => expand("x: prefix${{ inputs.x }}"), /whole-value/);
});
test("compare two contexts via CLI", () => {
  const r = spawnSync(
    process.execPath,
    [
      "cli.mjs",
      "dynamic.yml",
      "dynamic.yml",
      "--before-context",
      "old.json",
      "--after-context",
      "new.json",
    ],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).added.length, 2);
});
