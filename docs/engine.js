const MAX_SOURCE = 12000;
const MAX_STEPS = 400;
const MAX_TOKENS = 3000;
const keywords = new Set(["let", "print", "if", "else", "while", "true", "false"]);
const precedence = new Map([
  ["==", 1], ["!=", 1], ["<", 2], ["<=", 2], [">", 2], [">=", 2],
  ["+", 3], ["-", 3], ["*", 4], ["/", 4], ["%", 4]
]);

export class TraceError extends Error {
  constructor(message, token) {
    super(message);
    this.name = "TraceError";
    this.line = token.line;
    this.column = token.column;
  }
}

function tokenize(text) {
  const tokens = [];
  let index = 0;
  let line = 1;
  let column = 1;
  const at = () => ({ line, column });
  const advance = () => {
    const char = text[index++];
    if (char === "\n") { line++; column = 1; }
    else column++;
    return char;
  };
  const read = pattern => {
    const start = index;
    while (index < text.length && pattern.test(text[index])) advance();
    return text.slice(start, index);
  };

  while (index < text.length) {
    const char = text[index];
    if (/\s/u.test(char)) { advance(); continue; }
    if (text.startsWith("//", index)) {
      read(/[^\n]/u);
      continue;
    }
    const origin = at();
    if (tokens.length >= MAX_TOKENS) throw new TraceError("This program has too many tokens.", origin);
    if (/[0-9]/u.test(char)) {
      let digits = read(/[0-9]/u);
      if (text[index] === "." && /[0-9]/u.test(text[index + 1] ?? "")) {
        advance();
        digits += "." + read(/[0-9]/u);
      }
      const value = Number(digits);
      if (!Number.isFinite(value)) throw new TraceError("Number is too large.", origin);
      tokens.push({ type: "number", value, ...origin });
    } else if (/[a-zA-Z_]/u.test(char)) {
      const value = read(/[a-zA-Z_0-9]/u);
      tokens.push({ type: keywords.has(value) ? value : "identifier", value, ...origin });
    } else {
      const pair = text.slice(index, index + 2);
      if (["<=", ">=", "==", "!="].includes(pair)) {
        advance();
        advance();
        tokens.push({ type: pair, ...origin });
      } else if ("+-*/%=<>(){};!".includes(char)) {
        advance();
        tokens.push({ type: char, ...origin });
      } else {
        throw new TraceError("Unexpected character " + JSON.stringify(char) + ".", origin);
      }
    }
  }
  tokens.push({ type: "end", ...at() });
  return tokens;
}

class Parser {
  constructor(tokens) { this.tokens = tokens; this.index = 0; }
  peek() { return this.tokens[this.index]; }
  is(type) { return this.peek().type === type; }
  consume() { return this.tokens[this.index++]; }
  expect(type, message) {
    if (!this.is(type)) throw new TraceError(message, this.peek());
    return this.consume();
  }
  program() {
    const body = [];
    while (!this.is("end")) body.push(this.statement(0));
    return body;
  }
  block(depth) {
    this.expect("{", "Expected '{' before the block.");
    const body = [];
    while (!this.is("}") && !this.is("end")) body.push(this.statement(depth));
    this.expect("}", "Expected '}' to close the block.");
    return body;
  }
  statement(depth) {
    const token = this.consume();
    if (depth > 40) throw new TraceError("Blocks are nested too deeply.", token);
    if (token.type === "if" || token.type === "while") {
      this.expect("(", "Expected '(' before the condition.");
      const condition = this.expression();
      this.expect(")", "Expected ')' after the condition.");
      const body = this.block(depth + 1);
      let alternative = [];
      if (token.type === "if" && this.is("else")) {
        this.consume();
        alternative = this.block(depth + 1);
      }
      return { kind: token.type, token, condition, body, alternative };
    }
    if (["let", "identifier", "print"].includes(token.type)) {
      const name = token.type === "let" ? this.expect("identifier", "Expected a variable name.") : token;
      if (token.type !== "print") this.expect("=", "Expected '='.");
      const value = this.expression();
      this.expect(";", "Expected ';' after the statement.");
      return { kind: token.type === "identifier" ? "assign" : token.type, token, name, value };
    }
    throw new TraceError("Expected let, an assignment, print, if, or while.", token);
  }
  expression(minimum = 0, depth = 0) {
    if (depth > 64) throw new TraceError("Expression is nested too deeply.", this.peek());
    let left = this.prefix(depth);
    while ((precedence.get(this.peek().type) ?? -1) >= minimum) {
      const token = this.consume();
      const right = this.expression(precedence.get(token.type) + 1, depth + 1);
      left = { kind: "binary", token, left, right };
    }
    return left;
  }
  prefix(depth) {
    const token = this.peek();
    switch (token.type) {
      case "number":
      case "true":
      case "false":
      case "identifier":
        this.consume();
        return { kind: token.type, token };
      case "-":
      case "!":
        this.consume();
        return { kind: "unary", token, value: this.expression(5, depth + 1) };
      case "(": {
        this.consume();
        const value = this.expression(0, depth + 1);
        this.expect(")", "Expected ')' after the expression.");
        return value;
      }
      default:
        throw new TraceError("Expected a number, variable, boolean, or expression.", token);
    }
  }
}

function expectNumber(value, token) {
  if (typeof value !== "number") throw new TraceError("This operator needs numbers.", token);
  return value;
}

function expectBoolean(value, token) {
  if (typeof value !== "boolean") throw new TraceError("Expected a boolean condition.", token);
  return value;
}

function evaluate(node, variables) {
  const { token } = node;
  switch (node.kind) {
    case "number": return token.value;
    case "true": return true;
    case "false": return false;
    case "identifier":
      if (!variables.has(token.value)) throw new TraceError("Unknown variable '" + token.value + "'.", token);
      return variables.get(token.value);
    case "unary": {
      const value = evaluate(node.value, variables);
      return token.type === "-" ? -expectNumber(value, token) : !expectBoolean(value, token);
    }
    case "binary":
      return calculate(token, evaluate(node.left, variables), evaluate(node.right, variables));
    default:
      throw new Error("Unknown expression.");
  }
}

function calculate(token, left, right) {
  const type = token.type;
  if (type === "==") return left === right;
  if (type === "!=") return left !== right;
  const a = expectNumber(left, token);
  const b = expectNumber(right, token);
  if ((type === "/" || type === "%") && b === 0) throw new TraceError("Cannot divide by zero.", token);
  let result;
  switch (type) {
    case "<": return a < b;
    case "<=": return a <= b;
    case ">": return a > b;
    case ">=": return a >= b;
    case "+": result = a + b; break;
    case "-": result = a - b; break;
    case "*": result = a * b; break;
    case "/": result = a / b; break;
    case "%": result = a % b; break;
  }
  if (!Number.isFinite(result)) throw new TraceError("Number is too large.", token);
  return Object.is(result, -0) ? 0 : result;
}

export function traceProgram(source, { maxSteps = MAX_STEPS } = {}) {
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > MAX_STEPS)
    throw new RangeError("Step limit must be between 1 and " + MAX_STEPS + ".");
  const steps = [];
  const variables = new Map();
  const output = [];
  let failure = null;

  function record(token, action) {
    steps.push({ line: token.line, column: token.column, action, variables: [...variables], output: [...output] });
  }

  function checkStep(token) {
    if (steps.length >= maxSteps) throw new TraceError("Stopped at the " + maxSteps + "-step limit.", token);
  }

  function run(body) {
    for (const statement of body) {
      const { token, kind } = statement;
      if (kind === "while" || kind === "if") {
        do {
          checkStep(token);
          const value = expectBoolean(evaluate(statement.condition, variables), statement.condition.token);
          record(token, (kind === "while" ? "Loop" : "Branch") + " condition is " + value);
          if (value) run(statement.body);
          else {
            if (kind === "if") run(statement.alternative);
            break;
          }
        } while (kind === "while");
        continue;
      }
      checkStep(token);
      const value = evaluate(statement.value, variables);
      if (kind === "print") {
        output.push(value);
        record(token, "Print " + value);
        continue;
      }
      const name = statement.name.value;
      if (kind === "let" && variables.has(name))
        throw new TraceError("'" + name + "' is already defined.", statement.name);
      if (kind === "assign" && !variables.has(name))
        throw new TraceError("Declare '" + name + "' with let before assigning to it.", statement.name);
      variables.set(name, value);
      record(token, name + " = " + value);
    }
  }

  try {
    if (source.length > MAX_SOURCE) throw new TraceError("This program is longer than 12,000 characters.", { line: 1, column: 1 });
    run(new Parser(tokenize(source.replace(/\r\n?/gu, "\n"))).program());
  } catch (error) {
    if (!(error instanceof TraceError)) throw error;
    failure = { message: error.message, line: error.line, column: error.column };
  }
  return { steps, output, error: failure };
}
