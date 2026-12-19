import { compare, expand } from "./matrix.mjs";
import { snapshot } from "./resolve.mjs";
const el = (id) => document.getElementById(id);
const before = el("before"),
  after = el("after"),
  copy = el("copy"),
  results = el("results"),
  summary = el("summary");
let markdown;
function read(field) {
  try {
    const json = el(field.id + "Context").value.trim();
    return expand(field.value, json ? snapshot(json) : {});
  } catch (error) {
    throw Error(field.id + " — " + error.message);
  }
}
function render() {
  results.replaceChildren();
  copy.disabled = true;
  copy.textContent = "Copy PR summary";
  try {
    const a = read(before),
      b = read(after),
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
    const visible = rows.filter(
      (x) => x.kind !== "unchanged" || el("same").checked,
    );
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
        rows.length
          ? "All configurations match."
          : "Both matrices generate zero jobs.",
      );
    markdown =
      "### CI matrix\n\n" +
      summary.textContent +
      "\n\n" +
      visible
        .slice(0, 50)
        .map(({ kind, row }) => "    " + kind + " " + JSON.stringify(row))
        .join("\n") +
      (visible.length > 50 ? "\n\nFirst 50 visible jobs only." : "");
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
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(markdown);
    copy.textContent = "Copied!";
  } catch {
    prompt("Copy Markdown", markdown);
  }
};
document.oninput = render;
render();
