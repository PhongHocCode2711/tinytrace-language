import { traceProgram } from "./engine.js";
import { buildTimeline, findStop, variableChanges } from "./debugger.js";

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
let timeline = null;
let position = 0;
const breakpoints = new Set();

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function resetGutter() {
  breakpoints.clear();
  gutter.replaceChildren();
  // Only lines in the current trace get buttons. While typing, a single
  // text node is enough even if the source contains thousands of newlines.
  const count = editor.value.split("\n").length;
  gutter.style.setProperty("--digits", String(count).length);
  let first = true;
  const rows = [];
  let text = "";
  for (let line = 1; line <= count; line++) {
    if (!timeline?.hits.has(line)) {
      text += line + "\n";
      continue;
    }
    if (text) rows.push(text);
    text = "";
    const button = element("button", line);
    button.type = "button";
    button.dataset.line = line;
    button.tabIndex = first ? 0 : -1;
    first = false;
    button.setAttribute("aria-label", "Breakpoint on line " + line);
    button.setAttribute("aria-pressed", "false");
    button.title = "Toggle breakpoint on line " + line;
    rows.push(button);
  }
  if (text) rows.push(text);
  gutter.replaceChildren(...rows);
  gutter.scrollTop = editor.scrollTop;
}

function toggleBreakpoint(line) {
  const button = gutter.querySelector('[data-line="' + line + '"]');
  if (!button) {
    $("#stop-hint").textContent = timeline ? "This line has no steps in the trace." : "Trace your program first.";
    return;
  }
  if (breakpoints.has(line)) breakpoints.delete(line);
  else breakpoints.add(line);
  button.setAttribute("aria-pressed", String(breakpoints.has(line)));
  renderBreakpoints();
}

function renderBreakpoints() {
  const markers = $("#markers");
  markers.replaceChildren();
  const hint = $("#stop-hint");
  $("#clear-stops").hidden = $("#jump-controls").hidden = breakpoints.size === 0;
  if (!breakpoints.size) {
    hint.textContent = !timeline ? "Trace your program to set breakpoints."
      : !timeline.hits.size ? "No executable lines in this program."
      : "Select a line number to jump between visits to that line.";
    return;
  }
  for (const line of [...breakpoints].sort((a, b) => a - b)) {
    const hits = timeline.hits.get(line);
    const marker = element("button", "Line " + line + " ×");
    marker.type = "button";
    marker.setAttribute("aria-label", "Remove breakpoint on line " + line);
    marker.title = hits.length + (hits.length === 1 ? " hit" : " hits");
    if (hits.includes(position)) marker.setAttribute("aria-current", "step");
    marker.addEventListener("click", () => {
      toggleBreakpoint(line);
      if (breakpoints.size) markers.firstElementChild.focus();
      else editor.focus();
    });
    markers.append(marker);
  }
  const { frames, hits } = timeline;
  const current = frames[position].line;
  const total = [...breakpoints].reduce((n, line) => n + hits.get(line).length, 0);
  hint.textContent = breakpoints.has(current)
    ? "Line " + current + " · Hit " + (hits.get(current).indexOf(position) + 1) + " of " + hits.get(current).length
    : total + (total === 1 ? " hit in this trace" : " hits in this trace");
  $("#prev-stop").disabled = findStop(frames, breakpoints, position, -1) === null;
  $("#next-stop").disabled = findStop(frames, breakpoints, position, 1) === null;
}

function lineOffset(line, scroll) {
  const height = Number.parseFloat(getComputedStyle(editor).lineHeight);
  const target = Number.parseFloat(getComputedStyle(editor).paddingTop) + (line - 1) * height;
  if (scroll && (target < editor.scrollTop || target + height > editor.scrollTop + editor.clientHeight))
    editor.scrollTop = Math.max(0, target - 2 * height);
  gutter.scrollTop = editor.scrollTop;
  return target - editor.scrollTop;
}

function highlightLine(line, failed, scroll) {
  gutter.querySelector(".active,.failing")?.classList.remove("active", "failing");
  editor.classList.toggle("active-line", Boolean(line) && !failed);
  editor.classList.toggle("error-line", Boolean(line) && failed);
  if (!line) return;
  gutter.querySelector('[data-line="' + line + '"]')?.classList.add(failed ? "failing" : "active");
  editor.style.setProperty("--line-top", lineOffset(line, scroll) + "px");
}

function render(scroll = true) {
  const count = timeline ? timeline.frames.length - 1 : 0;
  const step = timeline?.frames[position];
  const last = position === count;
  const failed = Boolean(step?.failed);
  $("#back").disabled = position < 1;
  $("#next").disabled = last;
  $("#end").disabled = last;
  scrubber.max = count;
  scrubber.value = position;
  scrubber.disabled = count === 0;
  $("#step-count").textContent = position + " / " + count;
  $("#step-action").textContent = !timeline ? "Trace this program to see the steps."
    : failed ? "Execution stopped."
    : step?.action ?? (count ? "Ready. Select Next to execute the first step." : "Program has no statements.");

  const line = step?.line;
  const location = $("#source-location");
  location.hidden = !line;
  location.textContent = "Line " + (line ?? "");
  errorBox.hidden = !failed;
  errorBox.textContent = failed
    ? "Line " + line + ", column " + step.column + ". " + step.message : "";
  highlightLine(line, failed, scroll);
  renderBreakpoints();

  const variables = $("#variables");
  variables.replaceChildren();
  const changes = new Map(variableChanges(timeline?.frames ?? [], position).map(change => [change.name, change]));
  for (const [name, value] of step?.variables ?? []) {
    const row = element("div", undefined, "variable");
    const change = changes.get(name);
    const cell = element("dd");
    if (change) {
      row.classList.add("changed");
      if (change.previous !== undefined) cell.append(element("span", change.previous + " → ", "before"));
      else row.classList.add("created");
    }
    cell.append(String(value));
    row.append(element("dt", name), cell);
    variables.append(row);
  }
  if (!variables.children.length) variables.append(element("div", "No variables yet", "empty"));
  const output = $("#output");
  output.classList.toggle("empty", !step?.output.length);
  output.textContent = step?.output.length ? step.output.join("\n") : "No output yet";
}

function runTrace() {
  const keep = [...breakpoints];
  timeline = buildTimeline(traceProgram(editor.value));
  resetGutter();
  for (const line of keep) {
    if (!timeline.hits.has(line)) continue;
    breakpoints.add(line);
    gutter.querySelector('[data-line="' + line + '"]').setAttribute("aria-pressed", "true");
  }
  position = timeline.frames.length === 2 && timeline.frames[1].failed ? 1 : 0;
  render();
}

function chooseExample() {
  editor.value = examples[select.value];
  editor.scrollTop = 0;
  breakpoints.clear();
  runTrace();
}

function jumpToStop(direction) {
  const target = findStop(timeline.frames, breakpoints, position, direction);
  if (target !== null) {
    position = target;
    render();
  }
}

select.addEventListener("change", chooseExample);
editor.addEventListener("input", () => {
  select.value = "custom";
  timeline = null;
  position = 0;
  resetGutter();
  render(false);
});
editor.addEventListener("scroll", () => {
  gutter.scrollTop = editor.scrollTop;
  const frame = timeline?.frames[position];
  highlightLine(frame?.line, Boolean(frame?.failed), false);
});
editor.addEventListener("keydown", event => {
  if (event.key === "F9") {
    event.preventDefault();
    toggleBreakpoint(editor.value.slice(0, editor.selectionStart).split("\n").length);
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    runTrace();
  }
});
$("#trace").addEventListener("click", runTrace);
$("#back").addEventListener("click", () => { position--; render(); });
$("#next").addEventListener("click", () => { position++; render(); });
$("#end").addEventListener("click", () => { position = timeline.frames.length - 1; render(); });
scrubber.addEventListener("input", () => { position = Number(scrubber.value); render(); });

gutter.addEventListener("click", event => {
  if (event.target.matches("button")) toggleBreakpoint(Number(event.target.dataset.line));
});
gutter.addEventListener("focusin", event => {
  if (!event.target.matches("button")) return;
  gutter.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
  event.target.tabIndex = 0;
  lineOffset(Number(event.target.dataset.line), true);
});
gutter.addEventListener("keydown", event => {
  if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...gutter.querySelectorAll("button")];
  const index = buttons.indexOf(event.target);
  const target = event.key === "Home" ? buttons[0] : event.key === "End" ? buttons.at(-1)
    : buttons[index + (event.key === "ArrowDown" ? 1 : -1)];
  target?.focus({ preventScroll: true });
});
$("#clear-stops").addEventListener("click", () => {
  breakpoints.clear();
  for (const b of gutter.querySelectorAll('[aria-pressed="true"]')) b.setAttribute("aria-pressed", "false");
  renderBreakpoints();
  editor.focus();
});
for (const [selector, direction] of [["#prev-stop", -1], ["#next-stop", 1]]) {
  $(selector).addEventListener("click", () => jumpToStop(direction));
}

// A native horizontal scrollbar can shorten the editor's visible area.
new ResizeObserver(() => {
  gutter.style.height = editor.clientHeight + "px";
  gutter.scrollTop = editor.scrollTop;
}).observe(editor);

const loopDemo = location.hash === "#loop";
if (loopDemo) select.value = "sum";
chooseExample();
if (loopDemo) {
  toggleBreakpoint(6);
  jumpToStop(1);
  jumpToStop(1);
}
