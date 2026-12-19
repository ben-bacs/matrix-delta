import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
function check(t, inputs) {
  const dir = mkdtempSync(join(tmpdir(), "md-action-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    GITHUB_OUTPUT: join(dir, "counts"),
    GITHUB_STEP_SUMMARY: join(dir, "summary"),
    INPUT_BEFORE: "before.yml",
    INPUT_AFTER: "after.yml",
    ...inputs,
  };
  const r = spawnSync(process.execPath, ["action/index.cjs"], {
    env,
    encoding: "utf8",
  });
  return {
    ...r,
    counts: () => readFileSync(env.GITHUB_OUTPUT, "utf8"),
    report: () => readFileSync(env.GITHUB_STEP_SUMMARY, "utf8"),
  };
}
test("action reports all counts", (t) => {
  const r = check(t, {});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(
    r.counts(),
    "before=4\nafter=5\nadded=3\nremoved=2\nunchanged=2\n",
  );
  assert.match(r.report(), /4 → 5 jobs/);
});
test("action emits summary before failing guard", (t) => {
  const r = check(t, {
    "INPUT_MAX-JOBS": "4",
    "INPUT_FAIL-ON-REMOVAL": "true",
  });
  assert.equal(r.status, 1);
  assert.match(r.report(), /removed, 5 jobs exceed/);
});
test("action rejects invalid guard", (t) =>
  assert.equal(check(t, { "INPUT_FAIL-ON-REMOVAL": "yes" }).status, 2));
import { addedMatrix } from "./added.mjs";
test("emit complete include JSON only on request", (t) => {
  const r = check(t, { "INPUT_EMIT-ADDED-MATRIX": "true" });
  assert.equal(r.status, 0, r.stderr);
  const { include } = JSON.parse(
    r.counts().split("\n")[0].slice("added-matrix=".length),
  );
  assert.deepEqual(
    include.map((x) => x.node),
    [24, 24, 24],
  );
});
test("empty delta emits no work", (t) => {
  const r = check(t, {
    INPUT_AFTER: "before.yml",
    "INPUT_EMIT-ADDED-MATRIX": "true",
  });
  assert.match(r.counts(), /added-matrix=\{"include":\[\]\}/);
});
test("enforce row and byte limits without truncation", () => {
  assert.equal(addedMatrix(Array(256).fill({ x: 1 })).include.length, 256);
  assert.throws(() => addedMatrix(Array(257).fill({ x: 1 })), /256/);
  assert.throws(() => addedMatrix([{ x: "é".repeat(33000) }]), /64 KiB/);
});
test("Action emits missing count and reports failed requirements", (t) => {
  const r = check(t, {
    INPUT_REQUIRE: "required.yml",
    INPUT_AFTER: "before.yml",
  });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.counts(), /missing=2/);
  assert.match(r.report(), /0 of 2 matched/);
});
