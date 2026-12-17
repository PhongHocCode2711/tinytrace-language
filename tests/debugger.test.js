import assert from "node:assert/strict";
import test from "node:test";
import { traceProgram } from "../docs/engine.js";
import { buildTimeline, findStop, variableChanges } from "../docs/debugger.js";

const loop = [
  "let n = 0;",
  "while (n < 3) {",
  "  n = n + 1;",
  "}",
  "print n;"
].join("\n");

test("jump between loop hits in both directions without re-executing or wrapping", () => {
  const { frames, hits } = buildTimeline(traceProgram(loop));
  assert.deepEqual(hits.get(3), [3, 5, 7]);
  const stops = new Set([3, 5]);
  assert.equal(findStop(frames, stops, 0, 1), 3);
  assert.equal(findStop(frames, stops, 3, 1), 5);
  assert.equal(findStop(frames, stops, 5, -1), 3);
  assert.equal(findStop(frames, stops, 7, 1), 9);
  assert.equal(findStop(frames, stops, 9, -1), 7);
  assert.equal(findStop(frames, stops, 3, -1), null);
  assert.equal(findStop(frames, stops, 9, 1), null);
  assert.equal(findStop(frames, new Set(), 4, 1), null);
  assert.throws(() => findStop(frames, stops, 1, 0), RangeError);
});

test("diffs compare adjacent frames even after a seek and preserve false and zero", () => {
  const { frames } = buildTimeline(traceProgram("let b = false; b = true; let n = 0; n = 1; n = 1; print n;"));
  assert.deepEqual(variableChanges(frames, 0), []);
  assert.deepEqual(variableChanges(frames, 4), [{ name: "n", previous: 0, value: 1 }]);
  assert.deepEqual(variableChanges(frames, 1), [{ name: "b", previous: undefined, value: false }]);
  assert.deepEqual(variableChanges(frames, 2), [{ name: "b", previous: false, value: true }]);
  assert.deepEqual(variableChanges(frames, 5), []);
  assert.deepEqual(variableChanges(frames, 6), []);
});

test("failures keep the final successful snapshot and get a separate stop", () => {
  const trace = traceProgram("let x = 4;\nprint x;\nx = x / 0;");
  const original = structuredClone(trace);
  const { frames, hits } = buildTimeline(trace);
  assert.equal(frames.length, 4);
  assert.equal(frames[2].action, "Print 4");
  assert.equal(frames[3].failed, true);
  assert.deepEqual(frames[3].variables, [["x", 4]]);
  assert.deepEqual(frames[3].output, [4]);
  assert.deepEqual(variableChanges(frames, 3), []);
  assert.deepEqual(hits.get(3), [3]);
  assert.deepEqual(trace, original);
});

test("a skipped branch has no hits and two statements on one line each get a hit", () => {
  const { hits } = buildTimeline(traceProgram("if (false) {\nprint 9;\n}\nprint 0; print 1;"));
  assert.equal(hits.has(2), false);
  assert.deepEqual(hits.get(4), [2, 3]);
});

test("empty programs, early errors and the instruction limit have valid bounds", () => {
  assert.equal(buildTimeline(traceProgram("// comment")).frames.length, 1);
  const early = buildTimeline(traceProgram("print ;"));
  assert.equal(early.frames.length, 2);
  assert.equal(early.frames[1].failed, true);
  assert.deepEqual(early.frames[1].variables, []);
  const capped = buildTimeline(traceProgram("while (true) {}"));
  assert.equal(capped.frames.length, 402);
  assert.equal(findStop(capped.frames, new Set([1]), 400, 1), 401);
  assert.equal(capped.frames.at(-1).failed, true);
});
