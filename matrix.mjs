import { resolve } from "./resolve.mjs";
import { parse } from "yaml";
const map = (x) => x && typeof x === "object" && !Array.isArray(x);
const scalar = (x) =>
  ["string", "boolean"].includes(typeof x) || Number.isFinite(x);
const validValue = (x) =>
  scalar(x) ||
  (map(x) && Object.keys(x).length > 0 && Object.values(x).every(scalar));
const canonical = (x) =>
  map(x)
    ? Object.fromEntries(
        Object.keys(x)
          .sort()
          .map((key) => [key, canonical(x[key])]),
      )
    : x;
const id = (x) => JSON.stringify(canonical(x));
const equal = (x, y) => x === y || (map(x) && map(y) && id(x) === id(y));
const matches = (row, rule) =>
  Object.keys(rule).every(
    (k) => Object.hasOwn(row, k) && equal(row[k], rule[k]),
  );
export function coverage(rows, source) {
  if (source.length > 32768 || source.includes("${{"))
    throw Error("Use static requirements up to 32768 characters");
  const rules = parse(source, {
    maxAliasCount: 0,
    stringKeys: true,
    prettyErrors: false,
  });
  if (
    !Array.isArray(rules) ||
    !rules.length ||
    rules.length > 256 ||
    !rules.every(
      (r) =>
        map(r) && Object.keys(r).length && Object.values(r).every(validValue),
    )
  )
    throw Error(
      "Expected 1–256 nonempty requirements with scalar or flat object values",
    );
  return {
    required: rules.length,
    missing: rules.filter((rule) => !rows.some((row) => matches(row, rule))),
  };
}
export function coverageReport({ required, missing }) {
  return [
    "Required coverage · " +
      (required - missing.length) +
      " of " +
      required +
      " matched",
    "",
    ...missing.slice(0, 20).map((row) => "    Missing " + JSON.stringify(row)),
    ...(missing.length > 20 ? ["", "Showing first 20 missing rules."] : []),
  ].join("\n");
}
export function expand(source, context = {}) {
  if (source.length > 32768)
    throw Error("Use matrix YAML up to 32768 characters.");
  const data = resolve(
    parse(source, {
      maxAliasCount: 0,
      stringKeys: true,
      prettyErrors: false,
    }),
    context,
  );
  if (!map(data)) throw Error("Paste the mapping inside strategy.matrix.");
  const { include = [], exclude = [], ...axes } = data;
  const keys = Object.keys(axes);
  if (keys.length > 32 || (!keys.length && !include.length))
    throw Error("Provide 1–32 axes or an include list.");
  for (const rules of [include, exclude]) {
    if (
      !Array.isArray(rules) ||
      rules.length > 256 ||
      !rules.every(
        (r) =>
          map(r) && Object.keys(r).length && Object.values(r).every(validValue),
      )
    )
      throw Error(
        "Use up to 256 nonempty mappings with scalar or flat object values per rule list.",
      );
  }
  for (const rule of exclude)
    for (const key of Object.keys(rule))
      if (!keys.includes(key)) throw Error("Unknown exclusion axis " + key);
  let rows = keys.length ? [{}] : [];
  for (const key of keys) {
    const values = axes[key];
    if (!Array.isArray(values) || !values.length || !values.every(validValue))
      throw Error(key + " needs a nonempty list of scalars or flat objects.");
    if (rows.length * values.length > 4096)
      throw Error("Preview limited to 4096 candidate jobs.");
    rows = rows.flatMap((row) =>
      values.map((value) => ({ ...row, [key]: value })),
    );
  }
  rows = rows.filter((row) => !exclude.some((rule) => matches(row, rule)));
  const extras = [];
  for (const rule of include) {
    const targets = rows.filter((row) =>
      keys.every((k) => !Object.hasOwn(rule, k) || equal(row[k], rule[k])),
    );
    if (!targets.length) extras.push(rule);
    for (const row of targets)
      for (const [key, value] of Object.entries(rule))
        Object.defineProperty(row, key, {
          value,
          enumerable: true,
          configurable: true,
        });
  }
  return rows.concat(extras);
}
export function compare(before, after) {
  const result = { added: [], removed: [], unchanged: [] };

  const counts = new Map();
  for (const row of before) counts.set(id(row), (counts.get(id(row)) || 0) + 1);
  for (const row of after) {
    const n = counts.get(id(row));
    if (n) counts.set(id(row), n - 1);
    result[n ? "unchanged" : "added"].push(row);
  }
  for (const row of before)
    if (counts.get(id(row))) {
      result.removed.push(row);
      counts.set(id(row), counts.get(id(row)) - 1);
    }
  return result;
}
