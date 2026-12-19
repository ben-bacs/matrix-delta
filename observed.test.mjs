import { readFileSync } from "node:fs";
import { parse } from "yaml";
import test from "node:test";
import assert from "node:assert/strict";
import { expand, compare } from "./matrix.mjs";
import observed from "./observed.json" with { type: "json" };
const { jobs } = parse(readFileSync(".github/workflows/observe.yml", "utf8"));
assert.deepEqual(Object.keys(jobs).sort(), Object.keys(observed.rows).sort());
for (const [name, job] of Object.entries(jobs)) {
  test("GitHub matrix parity: " + name, () => {
    const actual = expand(JSON.stringify(job.strategy.matrix));
    const { added, removed } = compare(observed.rows[name], actual);
    assert.deepEqual({ added, removed }, { added: [], removed: [] });
  });
}
