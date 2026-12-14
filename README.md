# TinyTrace

TinyTrace runs a small programming language and lets you step through a program in the browser. Follow assignments, loop conditions and branches to see how variables and output change.

**JavaScript · Lexer, parser and interpreter · No runtime packages**

![TinyTrace stops on the final print statement with total set to 15 and recorded output on the right](screenshots/trace.png)

## Try it locally

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [127.0.0.1:8000](http://127.0.0.1:8000). Choose **Sum a sequence**, use **Next** a few times and jump to the end to see output `15`. Use **Back** and the slider to inspect earlier states. Try **Division by zero** to see how the interpreter reports the exact line and column.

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
