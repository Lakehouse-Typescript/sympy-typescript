import {
  type Expr,
  type Input,
  E,
  I,
  pi,
  oo,
  add,
  sub,
  mul,
  div,
  pow,
  neg,
  Rational,
  symbol,
  sympify,
} from "./core.js";
import { call, factorial } from "./functions.js";

export interface ParseOptions {
  locals?: Readonly<Record<string, Input>>;
  implicitMultiplication?: boolean;
}

const tokens =
  /\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[\p{L}_][\p{L}\p{N}_]*|\*\*|[+\-*/^!(),]/uy;
/** Parse a mathematical expression with right-associative powers. */
export function parse(source: string, options: ParseOptions = {}): Expr {
  let offset = 0,
    token = "",
    start = 0,
    depth = 0;
  function error(message: string): never {
    throw new SyntaxError(message + " at column " + (start + 1));
  }
  function next() {
    while (/\s/.test(source[offset] ?? "")) offset++;
    start = offset;
    if (offset === source.length) {
      token = "";
      return;
    }
    tokens.lastIndex = offset;
    const match = tokens.exec(source);
    if (!match) error("Unexpected character " + JSON.stringify(source[offset]));
    token = match[0];
    offset = tokens.lastIndex;
  }
  function take(s: string) {
    if (token !== s) return false;
    next();
    return true;
  }
  function atom(): Expr {
    if (take("-")) return neg(expression(30));
    if (take("+")) return expression(30);
    if (take("(")) {
      const inner = expression(0);
      if (!take(")")) error("Expected ')'");
      return inner;
    }
    const name = token;
    if (/^[\d.]/.test(name)) {
      next();
      return Rational(name);
    }
    if (!/^[\p{L}_]/u.test(name)) error("Expected an expression");
    next();
    const local =
      options.locals && Object.hasOwn(options.locals, name)
        ? options.locals[name]
        : undefined;
    if (local === undefined && take("(")) {
      const args: Expr[] = [];
      if (!take(")")) {
        do args.push(expression(0));
        while (take(","));
        if (!take(")")) error("Expected ',' or ')'");
      }
      return call(name, ...args);
    }
    if (local !== undefined) return sympify(local);
    switch (name) {
      case "pi":
      case "π":
        return pi;
      case "E":
        return E;
      case "I":
        return I;
      case "oo":
        return oo;
      default:
        return symbol(name);
    }
  }
  function expression(min: number): Expr {
    if (++depth > 256) error("Expression nesting exceeds 256");
    let lhs = atom();
    for (;;) {
      if (take("!")) {
        lhs = factorial(lhs);
        continue;
      }
      const op = token;
      const implicit = options.implicitMultiplication && /^[\p{L}_(]/u.test(op);
      const prec =
        op === "+" || op === "-"
          ? 10
          : op === "*" || op === "/" || implicit
            ? 20
            : op === "**" || op === "^"
              ? 40
              : -1;
      if (prec < min) break;
      if (!implicit) next();
      const rhs = expression(prec === 40 ? prec : prec + 1);
      lhs =
        op === "+"
          ? add(lhs, rhs)
          : op === "-"
            ? sub(lhs, rhs)
            : op === "/"
              ? div(lhs, rhs)
              : prec === 40
                ? pow(lhs, rhs)
                : mul(lhs, rhs);
    }
    depth--;
    return lhs;
  }
  next();
  const result = expression(0);
  if (token) error("Unexpected token " + JSON.stringify(token));
  return result;
}
