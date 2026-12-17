# TinyTrace

TinyTrace is a browser-based interpreter and debugger for a small programming language. Set a breakpoint on an assignment, jump between loop iterations and see how each step changed the variables.

[Explore a loop](https://phonghoccode2711.github.io/tinytrace-language/#loop) · [Interpreter](docs/engine.js) · [Debugger](docs/debugger.js) · [Tests](tests/)

[![The second visit to line 6 changes total from 1 to 3 while n is 2](screenshots/trace.png)](https://phonghoccode2711.github.io/tinytrace-language/#loop)

## What changed on the second iteration?

1. Open the [loop demo](https://phonghoccode2711.github.io/tinytrace-language/#loop). The program adds the numbers 1 through 5. On the second visit to line 6, `n` is 2 and `total` changes from 1 to 3.
2. Choose **Previous hit** to see `0 → 1`. Use **Next hit** to move forward, or **Go to end** to see the output, `15`.
3. Select **Division by zero** and **Go to end**. The error points to line 4. Click **Back** once to inspect the last successful assignment, `count = 0` on line 2.

Select any marked line number to toggle a breakpoint. In the editor, **F9** toggles the current line and **Ctrl/Cmd + Enter** traces the program. Editing the source clears the trace and its breakpoints. Tracing the same source again keeps them.

## Run locally

The interpreter runs in JavaScript without external packages. Serve the files with Python 3, then open [127.0.0.1:8000](http://127.0.0.1:8000).

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

## The language

```text
let i = 1;
let total = 0;
while (i <= 5) {
  total = total + i;
  i = i + 1;
}
print total;
```

- Statements include `let`, assignment, `print`, `if` with optional `else`, and `while`. Declarations, assignments and print statements end with a semicolon.
- Expressions support numbers, booleans, variables, parentheses, arithmetic and comparisons. Conditions must evaluate to booleans.
- Variables share a single namespace. Declare new variables before using them and declare loop counters before entering a loop. Comments begin with `//`.

## How the trace works

The lexer emits tokens with line and column positions. The parser builds an abstract syntax tree and uses precedence climbing for expressions, so multiplication binds more tightly than addition. The interpreter walks the tree and keeps a snapshot after each assignment, print or condition check. The UI can move backward by reading saved snapshots.

The [debugger](docs/debugger.js) indexes snapshots by source line. A breakpoint navigates the recorded trace and shows the state **after** the selected instruction. Diffs always compare that state with its immediate predecessor, even when jumping backward. A failed instruction gets a separate position that retains the last successful variables and output.

Only the interpreter runs user programs. Input is limited to 12,000 characters and 400 execution steps, with additional token and nesting limits. Even an empty loop consumes one step per condition check.

```mermaid
flowchart LR
    Text[Program text] --> Tokens[Tokens with positions]
    Tokens --> AST[Syntax tree]
    AST --> Interpreter[Interpreter]
    Interpreter --> Snapshots[Variable and output snapshots]
    Snapshots --> Index[Line index and variable changes]
    Index --> UI[Step and breakpoint controls]
```

## Verify

Run `node --test` with Node.js 22 or later. The [interpreter tests](tests/engine.test.js) cover precedence, control flow, error locations and limits. The [debugger tests](tests/debugger.test.js) cover repeated hits, skipped branches, variable changes and failure recovery.

For browser checks, install Playwright locally and run the script from the repository root.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tools/check-ui.mjs
```

The [browser checks](tools/check-ui.mjs) use isolated sessions at widths of 1,280, 390 and 320 pixels. Pass `--live` to test GitHub Pages or `--screenshots` to refresh the README images.

This portfolio project was built with Codex assistance.
