import { compare, expand, coverage, coverageReport } from "./matrix.mjs";
import { snapshot } from "./resolve.mjs";
import { addedMatrix } from "./added.mjs";
import { parse, stringify } from "yaml";
const el = (id) => document.getElementById(id);
const before = el("before"),
  after = el("after"),
  copy = el("copy"),
  results = el("results"),
  summary = el("summary");
let markdown, fullDiff, addedYaml;
const addedButton = el("added");
addedButton.onclick = async () => {
  try {
    await navigator.clipboard.writeText(addedYaml);
    addedButton.textContent = "Copied YAML";
  } catch {
    prompt("Copy matrix YAML", addedYaml);
  }
};
el("download").onclick = () => {
  if (!fullDiff) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(fullDiff, null, 2)], { type: "application/json" }),
  );
  link.download = "matrix-delta.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
const picker = el("job");
function discover() {
  const previous = picker.value;
  const docs = new Map(),
    ids = new Set();
  for (const field of [before, after]) {
    if (field.value.length > 524288)
      throw Error(field.id + " — Workflow exceeds 512 KiB");
    let doc;
    try {
      doc = parse(field.value, {
        stringKeys: true,
        maxAliasCount: 0,
        prettyErrors: false,
      });
    } catch (error) {
      throw Error(field.id + " — " + error.message);
    }
    if (doc?.jobs && typeof doc.jobs === "object" && !Array.isArray(doc.jobs)) {
      docs.set(field, doc.jobs);
      for (const [name, job] of Object.entries(doc.jobs)) {
        if (job?.strategy?.matrix != null) ids.add(name);
      }
    }
  }
  el("jobRow").hidden = !docs.size;
  picker.replaceChildren(...Array.from(ids, (name) => new Option(name, name)));
  if (ids.has(previous)) picker.value = previous;
  if (docs.size && !ids.size)
    throw Error("No strategy.matrix found in the workflow.");
  return docs;
}
function read(field, docs) {
  try {
    const json = el(field.id + "Context").value.trim();
    let source = field.value;
    if (docs.has(field)) {
      const jobs = docs.get(field),
        id = picker.value;
      if (!Object.hasOwn(jobs, id)) throw Error("Missing job " + id);
      const matrix = jobs[id]?.strategy?.matrix;
      if (matrix == null) throw Error("Missing strategy.matrix for " + id);
      source = JSON.stringify(matrix);
    }
    return expand(source, json ? snapshot(json) : {});
  } catch (error) {
    throw Error(field.id + " — " + error.message);
  }
}
function render() {
  results.replaceChildren();
  copy.disabled = true;
  addedButton.disabled = true;
  addedButton.textContent = "Copy added YAML";
  addedButton.title = "";
  addedYaml = "";
  fullDiff = null;
  const report = el("coverage");
  report.hidden = true;
  report.textContent = "";
  el("download").disabled = true;
  el("matches").textContent = "";
  copy.textContent = "Copy PR summary";
  try {
    const docs = discover();
    const a = read(before, docs),
      b = read(after, docs),
      diff = compare(a, b);
    const title =
      a.length +
      " → " +
      b.length +
      " jobs · " +
      diff.added.length +
      " added · " +
      diff.removed.length +
      " removed · " +
      diff.unchanged.length +
      " unchanged";
    summary.textContent =
      title +
      (Math.max(a.length, b.length) > 256
        ? " · Exceeds GitHub’s 256-job limit"
        : "");
    const rows = Object.entries(diff).flatMap(([kind, list]) =>
      list.map((row) => ({ kind, row })),
    );
    const policy = el("policy").value;
    if (policy.trim()) {
      try {
        diff.coverage = coverage(b, policy);
      } catch (error) {
        throw Error("Required coverage — " + error.message);
      }
      report.textContent = coverageReport(diff.coverage).trimEnd();
      report.hidden = false;
      report.className = diff.coverage.missing.length ? "missing" : "";
    }
    const q = el("filter").value.trim().toLowerCase();
    const visible = rows.filter(
      (x) =>
        (x.kind !== "unchanged" || el("same").checked) &&
        (!q ||
          (x.kind + " " + JSON.stringify(x.row)).toLowerCase().includes(q)),
    );
    if (q)
      el("matches").textContent =
        visible.length + " matching rows · totals and JSON include all jobs";
    const keys = [...new Set(visible.flatMap((x) => Object.keys(x.row)))];
    const table = document.createElement("table");
    function line(values, kind) {
      const tr = table.insertRow();
      tr.className = kind || "";
      for (const value of values) {
        const cell = document.createElement(kind ? "td" : "th");
        cell.textContent = value;
        tr.append(cell);
      }
    }
    if (visible.length) {
      line(["Change", ...keys]);
      for (const { kind, row } of visible.slice(0, 200))
        line(
          [
            {
              added: "+ Added",
              removed: "− Removed",
              unchanged: "= Unchanged",
            }[kind],
            ...keys.map((k) =>
              Object.hasOwn(row, k) ? JSON.stringify(row[k]) : "—",
            ),
          ],
          kind,
        );
      results.append(table);
      if (visible.length > 200)
        results.append("Showing first 200 jobs. Use the CLI for all rows.");
    } else
      results.append(
        q
          ? "No matching rows. Clear the filter or show unchanged jobs."
          : rows.length
            ? "All configurations match."
            : "Both matrices generate zero jobs.",
      );
    markdown =
      "### CI matrix" +
      (docs.size && /^[\w-]+$/.test(picker.value) ? " · " + picker.value : "") +
      "\n\n" +
      summary.textContent +
      (diff.coverage ? "\n\n" + report.textContent : "") +
      (q ? "\n\nFiltered view · " + visible.length + " matching rows" : "") +
      "\n\n" +
      visible
        .slice(0, 50)
        .map(({ kind, row }) => "    " + kind + " " + JSON.stringify(row))
        .join("\n") +
      (visible.length > 50 ? "\n\nFirst 50 visible jobs only." : "");
    fullDiff = diff;
    if (diff.added.length) {
      try {
        addedYaml = stringify(addedMatrix(diff.added), { lineWidth: 0 });
        if (addedYaml.includes("${{"))
          throw Error(
            "Expression-like values cannot be safely copied into a workflow",
          );
        if (addedYaml.length > 32768)
          throw Error("YAML exceeds 32768 characters");
        addedButton.textContent = "Copy added YAML (" + diff.added.length + ")";
        addedButton.disabled = false;
      } catch (error) {
        addedButton.title = error.message;
        addedButton.textContent = "YAML unavailable";
      }
    }
    el("download").disabled = false;
    copy.disabled = false;
  } catch (error) {
    summary.textContent = error.message;
  }
}
el("swap").onclick = () => {
  for (const suffix of ["", "Context"]) {
    const a = el("before" + suffix),
      b = el("after" + suffix);
    [a.value, b.value] = [b.value, a.value];
  }
  render();
};
el("reset").onclick = () => {
  for (const field of document.querySelectorAll("textarea"))
    field.value = field.defaultValue;
  el("contexts").open = false;
  render();
};
el("dynamic").onclick = () => {
  before.value = after.value =
    "node: ${{ fromJSON(needs.plan.outputs.versions) }}\nos: [linux, windows]";
  for (const [side, versions] of [
    ["before", [20, 22]],
    ["after", [22, 24, 26]],
  ]) {
    el(side + "Context").value = JSON.stringify(
      { needs: { plan: { outputs: { versions: JSON.stringify(versions) } } } },
      null,
      2,
    );
  }
  el("contexts").open = true;
  render();
};
el("workflow").onclick = () => {
  const example = `name: CI
on: push
jobs:
  tests:
    strategy:
      matrix:
        node: [20, 22]
    runs-on: ubuntu-latest
    steps:
      - run: echo "${"\${{ matrix.node }}"}"
  lint:
    strategy:
      matrix:
        os: [ubuntu-latest]
    runs-on: \${{ matrix.os }}
    steps:
      - run: echo lint`;
  before.value = example;
  after.value = example
    .replace("[20, 22]", "[22, 24]")
    .replace("[ubuntu-latest]", "[ubuntu-latest, windows-latest]");
  el("beforeContext").value = el("afterContext").value = "";
  el("contexts").open = false;
  picker.value = "";
  render();
};
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(markdown);
    copy.textContent = "Copied!";
  } catch {
    prompt("Copy Markdown", markdown);
  }
};
for (const name of ["reset", "workflow", "dynamic"])
  el(name).addEventListener(
    "click",
    () => {
      el("policy").value = "";
      el("rules").open = false;
      el("filter").value = "";
      el("same").checked = false;
    },
    true,
  );
el("tryRules").onclick = () => {
  el("reset").click();
  el("rules").open = true;
  el("policy").value =
    "- os: windows-latest\n  node: 24\n- os: ubuntu-latest\n  node: 20";
  render();
};
const demos = {
  upgrade: [
    "reset",
    "One more job, two lost checks. Add 20 back to the After list to restore both Node 20 jobs.",
  ],
  dynamic: [
    "dynamic",
    "Identical YAML, different outputs. Remove 26 from the After snapshot and watch two jobs disappear.",
  ],
  workflow: [
    "workflow",
    "The job count stays at two, but Node 20 disappears. Select lint to review the other job.",
  ],
  coverage: [
    "required",
    "One required job is missing. Add 20 to the After list to restore Ubuntu coverage.",
  ],
};
let current = "upgrade";
const share = el("share");
function guide(key) {
  current = key;
  for (const [name, [id]] of Object.entries(demos))
    el(id).setAttribute("aria-pressed", String(name === key));
  el("guide").textContent = demos[key][1];
  share.textContent = "Copy demo link";
  history.replaceState(null, "", "#demo=" + key);
}
function edited() {
  el("guide").textContent =
    "You’re comparing edited inputs. Demo links open the original example and exclude your edits.";
  share.textContent = "Copy demo link";
}
el("required").onclick = () => el("tryRules").click();
for (const [name, [id]] of Object.entries(demos))
  el(id).addEventListener("click", () => guide(name));
el("tryRules").addEventListener("click", () => guide("coverage"));
el("swap").addEventListener("click", edited);
share.onclick = async () => {
  const link = "https://ben-bacs.github.io/matrix-delta/#demo=" + current;
  try {
    await navigator.clipboard.writeText(link);
    share.textContent = "Link copied";
  } catch {
    prompt("Copy demo link", link);
  }
};
function start() {
  const key = new URLSearchParams(location.hash.slice(1)).get("demo");
  el(demos[Object.hasOwn(demos, key) ? key : "upgrade"][0]).click();
}
import starter from "./.github/workflows/try-matrix-delta.yml";
const sampleLink = document.querySelector("#quickstart a[download]");
sampleLink.download = "try-matrix-delta.yml";
sampleLink.href = URL.createObjectURL(
  new Blob([starter], { type: "application/yaml" }),
);
document.oninput = (e) => {
  if (e.target.matches("textarea,select")) edited();
  render();
};
window.addEventListener("hashchange", start);
start();
