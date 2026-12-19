import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { coverage } from "./matrix.mjs";
test("each required combination needs a single matching row", () => {
  const rows = [
    { os: "linux", node: 22 },
    { os: "win", node: 24 },
  ];
  assert.deepEqual(coverage(rows, "- {os: linux, node: 24}\n- {os: win}"), {
    required: 2,
    missing: [{ os: "linux", node: 24 }],
  });
});
test("typed and object values", () =>
  assert.deepEqual(
    coverage([{ v: 1, x: { a: 1, b: 2 } }], '- {v: "1"}\n- {x: {b: 2, a: 1}}')
      .missing,
    [{ v: "1" }],
  ));
test("invalid rules fail closed", () => {
  for (const data of [
    "",
    "[]",
    "- {}",
    "- {x: null}",
    "- {x: [1]}",
    "x: 2",
    "- x: ${{ inputs.x }}",
    "- {x: 1}\n".repeat(257),
  ])
    assert.throws(() => coverage([], data));
});
const cli = (file, ...args) =>
  spawnSync(
    process.execPath,
    ["cli.mjs", "before.yml", file, "--require", "required.yml", ...args],
    { encoding: "utf8" },
  );
test("planned retirement permitted", () => {
  const r = cli("after.yml");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).coverage, { required: 2, missing: [] });
});
test("preexisting gap triggers failure without removals", () => {
  const r = cli("before.yml");
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).coverage.missing.length, 2);
});
test("combine requirements with budget", () => {
  const r = cli("before.yml", "--format", "markdown", "--max-jobs", "3");
  assert.equal(r.status, 1);
  assert.match(r.stdout, /budget/);
  assert.match(r.stdout, /windows-latest/);
});
