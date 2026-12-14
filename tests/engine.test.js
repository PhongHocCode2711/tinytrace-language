import assert from "node:assert/strict";
import test from "node:test";
import { traceProgram } from "../docs/engine.js";

test("arithmetic precedence, parentheses and left associativity", () => {
  const result = traceProgram("print 2 + 3 * 4; print (2 + 3) * 4; print 16 / 4 / 2;");
  assert.equal(result.error, null);
  assert.deepEqual(result.output, [14, 20, 2]);
});

test("loop and branch record state in execution order", () => {
  const result = traceProgram([
    "let n = 3;", "let sum = 0;", "while (n > 0) {",
    "  sum = sum + n;", "  n = n - 1;", "}",
    "if (sum == 6) { print sum; } else { print 99; }"
  ].join("\n"));
  assert.equal(result.error, null);
  assert.deepEqual(result.output, [6]);
  assert.deepEqual(result.steps.filter(step => step.line === 3).map(step => step.action),
    ["Loop condition is true", "Loop condition is true", "Loop condition is true", "Loop condition is false"]);
  assert.deepEqual(result.steps[1].variables, [["n", 3], ["sum", 0]]);
  assert.deepEqual(result.steps.at(-1).variables, [["n", 0], ["sum", 6]]);
});

test("syntax and runtime errors point at the source location", () => {
  const syntax = traceProgram("// comment\r\nlet n = 1\r\nprint n;");
  assert.deepEqual(syntax.error, { line: 3, column: 1, message: "Expected ';' after the statement." });
  const divide = traceProgram("print 4;\nlet n = 4 / 0;");
  assert.equal(divide.error.line, 2);
  assert.equal(divide.error.column, 11);
  assert.deepEqual(divide.output, [4]);
  assert.match(divide.error.message, /zero/);
  assert.match(traceProgram("print missing;").error.message, /Unknown variable/);
  assert.match(traceProgram("if (4) { print 1; }").error.message, /boolean/);
});

test("the step limit stops empty loops and deeply nested expressions fail cleanly", () => {
  const loop = traceProgram("while (true) {}", { maxSteps: 12 });
  assert.equal(loop.steps.length, 12);
  assert.match(loop.error.message, /12-step limit/);
  const groups = traceProgram("print " + "(".repeat(100) + "1" + ")".repeat(100) + ";");
  assert.match(groups.error.message, /nested/);
  assert.match(traceProgram("window.alert(1);").error.message, /Unexpected character/);
});
