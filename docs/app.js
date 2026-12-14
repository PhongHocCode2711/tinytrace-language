import { traceProgram } from "./engine.js";

const $ = selector => document.querySelector(selector);
const editor = $("#editor");
const gutter = $("#gutter");
const select = $("#examples");
const scrubber = $("#scrubber");
const errorBox = $("#trace-error");
const examples = {
  sum: [
    "// Add the numbers from 1 to 5.",
    "let n = 1;",
    "let total = 0;",
    "",
    "while (n <= 5) {",
    "  total = total + n;",
    "  n = n + 1;",
    "}",
    "",
    "print total;"
  ].join("\n"),
  gcd: [
    "// Euclid's algorithm for 48 and 18.",
    "let a = 48;",
    "let b = 18;",
    "let remainder = 0;",
    "",
    "while (b != 0) {",
    "  remainder = a % b;",
    "  a = b;",
    "  b = remainder;",
    "}",
    "",
    "print a;"
  ].join("\n"),
  branch: [
    "let score = 72;",
    "let passed = score >= 50;",
    "",
    "if (passed) {",
    "  print true;",
    "} else {",
    "  print false;",
    "}"
  ].join("\n"),
  error: ["let total = 6;", "let count = 0;", "", "print total / count;"].join("\n")
};
let trace = null;
let position = 0;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function updateGutter() {
  const count = editor.value.split("\n").length;
  const rows = Array.from({ length: count }, (_, index) => element("span", index + 1));
  gutter.replaceChildren(...rows);
  gutter.scrollTop = editor.scrollTop;
}

function highlightLine(line, failed, scroll) {
  gutter.querySelector(".active,.failing")?.removeAttribute("class");
  editor.classList.toggle("active-line", Boolean(line) && !failed);
  editor.classList.toggle("error-line", Boolean(line) && failed);
  if (!line) return;
  gutter.children[line - 1]?.classList.add(failed ? "failing" : "active");
  const height = Number.parseFloat(getComputedStyle(editor).lineHeight);
  const target = 10 + (line - 1) * height;
  if (scroll && (target < editor.scrollTop || target + height > editor.scrollTop + editor.clientHeight))
    editor.scrollTop = Math.max(0, target - 2 * height);
  editor.style.setProperty("--line-top", target - editor.scrollTop + "px");
  gutter.scrollTop = editor.scrollTop;
}

function render(scroll = true) {
  const count = trace?.steps.length ?? 0;
  const step = position > 0 ? trace?.steps[position - 1] : null;
  const failure = trace?.error;
  const last = position === count;
  const failed = Boolean(failure) && last;
  $("#back").disabled = position < 1;
  $("#next").disabled = last;
  $("#end").disabled = last;
  scrubber.max = count;
  scrubber.value = position;
  scrubber.disabled = count === 0;
  $("#step-count").textContent = position + " / " + count;
  $("#step-action").textContent = !trace ? "Trace this program to see the steps."
    : failed ? "Execution stopped."
    : step?.action ?? (count ? "Ready. Select Next to execute the first step." : "Program has no statements.");

  const line = failed ? failure.line : step?.line;
  const location = $("#source-location");
  location.hidden = !line;
  location.textContent = "Line " + (line ?? "");
  errorBox.hidden = !failed;
  errorBox.textContent = failed
    ? "Line " + failure.line + ", column " + failure.column + ". " + failure.message : "";
  highlightLine(line, failed, scroll);

  const variables = $("#variables");
  variables.replaceChildren();
  for (const [name, value] of step?.variables ?? []) {
    const row = element("div", undefined, "variable");
    row.append(element("dt", name), element("dd", String(value)));
    variables.append(row);
  }
  if (!variables.children.length) variables.append(element("div", "No variables yet", "empty"));
  const output = $("#output");
  output.classList.toggle("empty", !step?.output.length);
  output.textContent = step?.output.length ? step.output.join("\n") : "No output yet";
}

function runTrace() {
  trace = traceProgram(editor.value);
  position = 0;
  render();
}

function chooseExample() {
  editor.value = examples[select.value];
  editor.scrollTop = 0;
  updateGutter();
  runTrace();
}

select.addEventListener("change", chooseExample);
editor.addEventListener("input", () => {
  select.value = "custom";
  trace = null;
  position = 0;
  updateGutter();
  render(false);
});
editor.addEventListener("scroll", () => {
  gutter.scrollTop = editor.scrollTop;
  const failure = trace?.error && position === trace.steps.length;
  const line = failure ? trace.error.line : trace?.steps[position - 1]?.line;
  highlightLine(line, Boolean(failure), false);
});
editor.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    runTrace();
  }
});
$("#trace").addEventListener("click", runTrace);
$("#back").addEventListener("click", () => { position--; render(); });
$("#next").addEventListener("click", () => { position++; render(); });
$("#end").addEventListener("click", () => { position = trace.steps.length; render(); });
scrubber.addEventListener("input", () => { position = Number(scrubber.value); render(); });

chooseExample();
