// Positions are the same in the slider, the line index and the inspector.
// Frame zero is the state before execution. A failure has its own position
// so that the last successful step remains inspectable.
export function buildTimeline(trace) {
  const initial = { variables: [], output: [] };
  const frames = [initial, ...trace.steps];
  if (trace.error) {
    const { variables, output } = frames.at(-1);
    frames.push({ ...trace.error, variables, output, failed: true });
  }
  const hits = new Map();
  for (let position = 1; position < frames.length; position++) {
    const { line } = frames[position];
    if (!hits.has(line)) hits.set(line, []);
    hits.get(line).push(position);
  }
  return { frames, hits };
}

// The trace is bounded to 400 instructions plus a possible failure.
// Search strictly beyond the current position, including repeated loop hits.
export function findStop(frames, breakpoints, position, direction) {
  if (direction !== 1 && direction !== -1) throw new RangeError("Expected direction 1 or -1.");
  if (!breakpoints.size) return null;
  for (let i = position + direction; i > 0 && i < frames.length; i += direction) {
    if (breakpoints.has(frames[i].line)) return i;
  }
  return null;
}

// Compare with the immediately preceding instruction even on a long jump
// or when moving backwards. A failed statement never changes the state.
export function variableChanges(frames, position) {
  const frame = frames[position];
  if (!position || !frame || frame.failed) return [];
  const before = new Map(frames[position - 1].variables);
  const changes = [];
  for (const [name, value] of frame.variables) {
    const previous = before.get(name);
    if (previous !== value) changes.push({ name, previous, value });
  }
  return changes;
}
