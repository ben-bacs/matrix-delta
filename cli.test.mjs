import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
const base = `"on": push
jobs:
  unrelated:
    runs-on: \${{ inputs.runner }}
  check:
    strategy:
      matrix:
        node: [20, 22]
        os: [linux]
`;
function run(t, after, ...args) {
  const dir = mkdtempSync(join(tmpdir(), "matrix-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const a = join(dir, "old.yml"),
    b = join(dir, "new.yml");
  writeFileSync(a, base);
  writeFileSync(b, after);
  return spawnSync(
    process.execPath,
    ["cli.mjs", a, b, "--job", "check", ...args],
    { encoding: "utf8" },
  );
}
test("select one job and guard a removed axis", (t) => {
  const result = run(t, base.replace("os: [linux]", ""), "--fail-on-removal");
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).added, [
    { node: 20 },
    { node: 22 },
  ]);
});
test("ignore expressions outside the selected matrix", (t) =>
  assert.equal(run(t, base).status, 0));
for (const [reason, source] of [
  ["Job not found", "jobs: {}"],
  ["Missing strategy.matrix", "jobs: {check: {}}"],
  ["Resolve expressions", base.replace("[20, 22]", "${{ inputs.versions }}")],
])
  test(reason, (t) => {
    const r = run(t, source);
    assert.equal(r.status, 2);
    assert.equal(r.stdout, "");
    assert.ok(
      r.stderr.includes("new.yml (job check)") && r.stderr.includes(reason),
      r.stderr,
    );
  });
test("snippet mode stays compatible", () => {
  const r = spawnSync(
    process.execPath,
    ["cli.mjs", "before.yml", "after.yml"],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 0);
  assert.equal(JSON.parse(r.stdout).removed.length, 2);
});
