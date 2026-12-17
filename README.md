# TinyTrace

TinyTrace runs a small programming language and lets you step through a program in the browser. Follow assignments, loop conditions and branches to see how variables and output change.

[Try TinyTrace](https://phonghoccode2711.github.io/tinytrace-language/) · [Interpreter](docs/engine.js) · [Tests](tests/engine.test.js)

[![TinyTrace stops on the final print statement with total set to 15 and recorded output on the right](screenshots/trace.png)](https://phonghoccode2711.github.io/tinytrace-language/)

## Try the interpreter

1. Open the [demo](https://phonghoccode2711.github.io/tinytrace-language/) and choose **Sum a sequence**. Click **Next** to watch `n` and `total` change.
2. Select **Go to end** to see the result, `15`. Use **Back** or drag the slider to inspect an earlier step.
3. Choose **Division by zero** and jump to the end. The interpreter points to the exact line and column of the error.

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

User code runs through the interpreter. The browser never evaluates it as JavaScript. Programs have source, token, nesting and step limits. A loop condition consumes a step even if its body is empty.

```mermaid
flowchart LR
    Text[Program text] --> Tokens[Tokens with positions]
    Tokens --> AST[Syntax tree]
    AST --> Interpreter[Interpreter]
    Interpreter --> Snapshots[Variable and output snapshots]
    Snapshots --> UI[Step controls]
```

## Verify

Run `node --test` using Node.js 22 or later. Tests cover operator precedence, loop and branch behavior, historical state, error locations and termination limits.

`docs/engine.js` contains the language implementation. `docs/app.js` renders the trace. This portfolio project was built with Codex assistance.
