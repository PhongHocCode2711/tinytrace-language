import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const files = new Set(["index.html", "app.js", "styles.css", "engine.js", "debugger.js"]);
const types = { html: "text/html", js: "text/javascript", css: "text/css" };
const live = process.argv.includes("--live");
const screenshots = process.argv.includes("--screenshots");
const server = createServer(async (req, res) => {
  const name = req.url.split("?")[0].slice(1) || "index.html";
  if (!files.has(name)) return res.writeHead(404).end();
  try {
    const body = await readFile(new URL("../docs/" + name, import.meta.url));
    res.writeHead(200, { "Content-Type": types[name.split(".").pop()] + "; charset=utf-8" });
    res.end(body);
  } catch {
    res.writeHead(500).end();
  }
});

const browser = await chromium.launch(process.env.CHROME ? { channel: "chrome" } : {});
try {
  if (!live) await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = live ? "https://phonghoccode2711.github.io/tinytrace-language/" : "http://127.0.0.1:" + server.address().port + "/";
  for (const width of [1280, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: width === 1280 ? 760 : 860 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", res => { if (res.status() >= 400) errors.push(res.url()); });
    await page.goto(url);
    await exercise(page);
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.close();
    console.log("PASS tinytrace-language", width + "px", live ? "GitHub Pages" : "local");
  }
} finally {
  await browser.close();
  if (server.listening) server.close();
}

async function capture(page, name) {
  if (!screenshots || page.viewportSize().width !== 1280) return;
  await page.mouse.move(0, 0);
  const path = fileURLToPath(new URL("../screenshots/" + name + ".png", import.meta.url));
  await page.screenshot({ path, animations: "disabled" });
}

async function exercise(page) {
  const text = selector => page.locator(selector).innerText();
  const mark = line => page.getByRole("button", { name: "Breakpoint on line " + line, exact: true });
  await page.locator("#next:enabled").waitFor();
  const offset = await mark(6).evaluate(b => {
    const editor = document.querySelector("#editor");
    return b.getBoundingClientRect().top - editor.getBoundingClientRect().top;
  });
  assert.ok(Math.abs(offset - 130) < 1, "Line 6 must line up with the code, got " + offset);
  await mark(6).click();
  await page.click("#next-stop");
  await page.click("#next-stop");
  assert.match(await text("#stop-hint"), /Hit 2 of 5/);
  assert.match(await text(".changed dd"), /1 → 3/);
  await capture(page, "trace");
  await page.click("#prev-stop");
  assert.match(await text(".changed dd"), /0 → 1/);
  await page.click("#trace");
  assert.equal(await mark(6).getAttribute("aria-pressed"), "true");
  await page.click("#end");
  assert.equal(await text("#output"), "15");
  await page.click("#clear-stops");
  assert.ok(await page.locator("#jump-controls").isHidden());
  await page.selectOption("#examples", "error");
  await page.click("#end");
  assert.match(await text("#trace-error"), /Line 4, column .*divide by zero/);
  await page.click("#back");
  assert.equal(await text("#source-location"), "Line 2");
  assert.ok(await page.locator("#trace-error").isHidden());
  await page.fill("#editor", "let n = 4;\nprint n * 3;");
  await page.press("#editor", "Control+Enter");
  await page.press("#editor", "Control+End");
  await page.press("#editor", "F9");
  assert.equal(await mark(2).getAttribute("aria-pressed"), "true");
  await page.click("#next-stop");
  assert.equal(await text("#output"), "12");
  await page.fill("#editor", "print ;");
  await page.click("#trace");
  assert.equal(await page.locator("#markers button").count(), 0);
  assert.match(await text("#trace-error"), /Line 1/);
  await page.fill("#editor", "let x = 1; //" + "w".repeat(160) + "\n" + "\n".repeat(60) + "print x;");
  await page.click("#trace");
  await page.click("#end");
  assert.equal(await text("#source-location"), "Line 62");
  const delta = await mark(62).evaluate(b => {
    const e = document.querySelector("#editor");
    return b.getBoundingClientRect().top - e.getBoundingClientRect().top - parseFloat(e.style.getPropertyValue("--line-top"));
  });
  assert.ok(Math.abs(delta) <= 1, "Highlight and line numbers diverged by " + delta);
  await mark(62).focus();
  await page.keyboard.press("Home");
  assert.ok(await mark(1).evaluate(b => document.activeElement === b && document.querySelector("#editor").scrollTop === 0));
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  assert.equal(await mark(62).getAttribute("aria-pressed"), "true");
  await page.goto(page.url() + "#loop");
  await page.reload();
  assert.match(await text("#stop-hint"), /Hit 2 of 5/);
  assert.match(await text(".changed dd"), /1 → 3/);
}
