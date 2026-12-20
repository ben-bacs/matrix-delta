import { readFileSync } from "node:fs";
import { expand } from "./matrix.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    }),
  );
  await page.goto(process.argv[2] || pathToFileURL("dist/index.html").href);
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.click("#reset");
    assert.match(
      await page.innerText("#summary"),
      /4 → 5 jobs · 3 added · 2 removed/,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.fill("#filter", "MACOS");
    assert.equal(await page.locator("#results tr").count(), 2);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#download"),
    ]);
    const diff = JSON.parse(readFileSync(await download.path(), "utf8"));
    assert.deepEqual(
      [diff.added.length, diff.removed.length, diff.unchanged.length],
      [3, 2, 2],
    );
    await page.click("#added");
    assert.deepEqual(
      expand(await page.evaluate(() => window.copied)),
      diff.added,
    );
    await page.fill("#filter", "no-such-platform");
    assert.match(await page.innerText("#results"), /No matching/);
    await page.fill("#filter", "");
    await page.click("#swap");
    assert.match(await page.innerText("#summary"), /5 → 4/);
    await page.fill("#before", "bad: [");
    assert.equal(await page.innerText("#results"), "");
    assert(await page.isDisabled("#copy"));
    assert(await page.isDisabled("#download"));
    assert(await page.isDisabled("#added"));
    await page.fill("#before", await page.inputValue("#after"));
    assert(await page.isDisabled("#added"));
    await page.click("#dynamic");
    assert.match(
      await page.innerText("#summary"),
      /4 → 6 jobs · 4 added · 2 removed/,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.click("#swap");
    assert.match(await page.innerText("#summary"), /6 → 4/);
    await page.fill("#afterContext", "{");
    assert.match(await page.innerText("#summary"), /Invalid context JSON/);
    assert.equal(await page.innerText("#results"), "");
    assert(await page.isDisabled("#copy"));
    await page.click("#reset");
    assert.match(await page.innerText("#summary"), /4 → 5 jobs/);
    await page.click("#workflow");
    assert.match(
      await page.innerText("#summary"),
      /2 → 2 jobs · 1 added · 1 removed/,
    );
    await page.selectOption("#job", "lint");
    assert.match(await page.innerText("#summary"), /1 → 2 jobs/);
    await page.click("#swap");
    assert.match(await page.innerText("#summary"), /2 → 1 jobs/);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.fill("#after", "jobs: {test: {}}");
    assert.match(await page.innerText("#summary"), /Missing job lint/);
    assert(await page.isDisabled("#copy"));
    await page.click("#rules summary");
    await page.click("#tryRules");
    assert.match(await page.innerText("#coverage"), /1 of 2 matched/);
    await page.fill("#filter", "zzz");
    assert.match(await page.innerText("#coverage"), /ubuntu-latest/);
    await page.click("#swap");
    assert.match(await page.innerText("#coverage"), /windows-latest/);
    await page.fill("#policy", "- {}");
    assert(await page.isDisabled("#download"));
    await page.click("#reset");
    assert(await page.isHidden("#coverage"));
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    const base = page.url().split("#")[0];
    for (const [key, expected] of [
      ["dynamic", "4 → 6"],
      ["workflow", "2 → 2"],
      ["coverage", "4 → 5"],
      ["unknown", "4 → 5"],
    ]) {
      await page.goto("about:blank");
      await page.goto(base + "#demo=" + key);

      assert((await page.innerText("#summary")).includes(expected));
      if (key === "coverage")
        assert.match(await page.innerText("#coverage"), /1 of 2/);
    }
    await page.fill("#before", "private: [123]");
    await page.click("#share");
    assert.equal(
      await page.evaluate(() => window.copied),
      "https://ben-bacs.github.io/matrix-delta/#demo=upgrade",
    );
    assert(!page.url().includes("private"));
    await page.click("#quickstart summary");
    const [sample] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#quickstart a[download]"),
    ]);
    assert.equal(
      readFileSync(await sample.path(), "utf8").replaceAll("\r", ""),
      readFileSync(".github/workflows/try-matrix-delta.yml", "utf8").replaceAll(
        "\r",
        "",
      ),
    );
    await page.click('a[href="matrix-diff.html"]');
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    assert(
      await page.locator("figure img").evaluate(async (img) => {
        await img.decode();
        return img.naturalWidth > 0;
      }),
    );
    await page.click('a[href="node-coverage.html"]');
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.click("a.try");
    assert.match(await page.innerText("#coverage"), /1 of 2/);
    console.log("Passed", width);
  }
} finally {
  await browser.close();
}
