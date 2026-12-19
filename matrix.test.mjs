import test from "node:test";
import assert from "node:assert/strict";
import { expand, compare } from "./matrix.mjs";
test("GitHub fruit example", () => {
  const jobs = expand(`fruit: [apple, pear]
animal: [cat, dog]
include:
 - {color: green}
 - {color: pink, animal: cat}
 - {fruit: apple, shape: circle}
 - {fruit: banana}
 - {fruit: banana, animal: cat}`);
  assert.equal(jobs.length, 6);
  assert.deepEqual(
    jobs.map((j) => j.color),
    ["pink", "green", "pink", "green", undefined, undefined],
  );
  assert.equal(jobs.filter((j) => j.shape).length, 2);
});
test("partial exclude then reintroduce", () =>
  assert.deepEqual(
    expand("x: [1,2]\ny: [3,4]\nexclude: [{x: 1}]\ninclude: [{x: 1, y: 4}]"),
    [
      { x: 2, y: 3 },
      { x: 2, y: 4 },
      { x: 1, y: 4 },
    ],
  ));
test("multiset swap", () =>
  assert.deepEqual(
    compare(
      [
        { a: 1, b: 2 },
        { a: 1, b: 2 },
      ],
      [{ b: 2, a: 1 }, { a: 2 }],
    ),
    {
      unchanged: [{ a: 1, b: 2 }],
      removed: [{ a: 1, b: 2 }],
      added: [{ a: 2 }],
    },
  ));
test("standalone include", () =>
  assert.equal(expand("include: [{a: 1},{b: 2}]").length, 2));
for (const input of [
  "{}",
  "x: []",
  "x: [a",
  'x: ["${{ inputs.a }}"]',
  "x: [{}]",
  Array.from({ length: 13 }, (_, i) => "k" + i + ": [0,1]").join("\n"),
])
  test("reject " + input.slice(0, 10), () =>
    assert.throws(() => expand(input)),
  );
test("object axes keep paired settings across the product", () => {
  const jobs = expand(
    "os: [linux, windows]\nnode: [{version: 20}, {version: 22, env: debug}]",
  );
  assert.equal(jobs.length, 4);
  assert.deepEqual(jobs[3], {
    os: "windows",
    node: { version: 22, env: "debug" },
  });
});
test("nested key order, types and duplicate counts", () => {
  const a = { node: { x: 1, y: true } },
    b = { node: { y: true, x: 1 } },
    c = { node: { x: "1", y: true } };
  assert.deepEqual(compare([a, a], [b, c]), {
    added: [c],
    removed: [a],
    unchanged: [b],
  });
});
test("match entire objects in both rule lists", () => {
  const jobs = expand(
    "node: [{x: 1, y: 2}, {x: 2}]\nexclude: [{node: {y: 2, x: 1}}]\ninclude: [{node: {x: 2}, fast: true}]",
  );
  assert.deepEqual(jobs, [{ node: { x: 2 }, fast: true }]);
});
test("context objects and unsupported deeper shapes", () => {
  assert.deepEqual(
    expand("node: ${{ inputs.versions }}", {
      inputs: { versions: [{ version: 24 }] },
    }),
    [{ node: { version: 24 } }],
  );
  for (const source of ["x: [{a: [1]}]", "x: [{a: {b: 1}}]", "x: [{a: null}]"])
    assert.throws(() => expand(source));
});
