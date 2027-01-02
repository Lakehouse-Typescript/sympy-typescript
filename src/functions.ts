import { identifier } from "./expression-types.js";
import {
  Expr,
  type Input,
  E,
  I,
  pi,
  zero,
  one,
  half,
  add,
  mul,
  div,
  neg,
  sqrt,
  coefficient,
  sympify,
  Integer,
} from "./core.js";

function sineOfPi(k: Expr): Expr | undefined {
  // Multiples of pi/12 cover sixths and quarters in each quadrant.
  if (!k.isNumber || 12n % k.q !== 0n) return undefined;
  const i = Number(((((k.p * 12n) / k.q) % 24n) + 24n) % 24n);
  const j = i % 12,
    n = Math.min(j, 12 - j);
  const v =
    n === 0
      ? zero
      : n === 2
        ? half
        : n === 3
          ? div(sqrt(2), 2)
          : n === 4
            ? div(sqrt(3), 2)
            : n === 6
              ? one
              : undefined;
  return v && i > 12 ? neg(v) : v;
}
const unary = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "exp",
  "sqrt",
  "Abs",
  "sign",
  "floor",
  "ceiling",
  "factorial",
]);
export function call(name: string, ...values: Input[]): Expr {
  if (!identifier.test(name)) throw new TypeError("Expected a function name");
  if (name === "ln") name = "log";
  if (name === "abs") name = "Abs";
  if (unary.has(name) && values.length !== 1)
    throw new TypeError(name + " expects one argument");
  if (name === "log" && values.length !== 1 && values.length !== 2)
    throw new TypeError("log expects a value and an optional base");
  const args = values.map(sympify),
    x = args[0];
  if (name === "sqrt") return sqrt(x);
  if (name === "factorial" && x.isNumber) {
    if (!x.isInteger || x.p < 0n || x.p > 10000n)
      throw new RangeError("Expected a nonnegative integer up to 10000");
    let f = 1n;
    for (let i = 2n; i <= x.p; i++) f *= i;
    return Integer(f);
  }
  if (name === "log") {
    if (args.length === 2) return div(log(x), log(args[1]));
    if (x.isOne) return zero;
    if (x === E) return one;
    if (x.isZero) throw new RangeError("log(0) is singular");
    if (x.name === "exp" && x.args[0]?.assumptions.real) return x.args[0];
  }
  if (name === "exp") {
    if (x.isZero) return one;
    if (x.isOne) return E;
    if (x.kind === "function" && x.name === "log") return x.args[0];
    if (x.equals(mul(pi, I))) return neg(one);
  }
  if (name === "Abs" && (x.isNumber || x.assumptions.positive))
    return x.isNumber && x.p < 0n ? neg(x) : x;
  if (name === "sign" && x.isNumber)
    return Integer(x.p < 0n ? -1 : x.p > 0n ? 1 : 0);
  if (x?.isNumber && (name === "floor" || name === "ceiling")) {
    const step =
      x.q === 1n
        ? 0n
        : name === "floor" && x.p < 0n
          ? -1n
          : name === "ceiling" && x.p > 0n
            ? 1n
            : 0n;
    return Integer(x.p / x.q + step);
  }
  if (
    [
      "sin",
      "cos",
      "tan",
      "sinh",
      "cosh",
      "tanh",
      "asin",
      "acos",
      "atan",
    ].includes(name)
  ) {
    if (x.isZero)
      return name === "cos" || name === "cosh"
        ? one
        : name === "acos"
          ? mul(half, pi)
          : zero;
    if (x.isOne && name === "acos") return zero;
    if (x.isOne && name === "asin") return mul(half, pi);
    if (x.isOne && name === "atan") return div(pi, 4);
    const [k, rest] = coefficient(x);
    if (rest === pi && ["sin", "cos", "tan"].includes(name)) {
      const s = sineOfPi(k),
        c = sineOfPi(add(k, half));
      if (s && c) return name === "sin" ? s : name === "cos" ? c : div(s, c);
    }
    if (k.p < 0n && name !== "acos")
      return mul(
        name === "cos" || name === "cosh" ? 1 : -1,
        call(name, neg(x)),
      );
  }
  return Expr.node("function", name, args);
}
export function FunctionSymbol(name: string): (...args: Input[]) => Expr {
  if (!identifier.test(name)) throw new TypeError("Expected a function name");
  return (...args) => call(name, ...args);
}
export const sin = (x: Input) => call("sin", x);
export const cos = (x: Input) => call("cos", x);
export const tan = (x: Input) => call("tan", x);
export const asin = (x: Input) => call("asin", x);
export const acos = (x: Input) => call("acos", x);
export const atan = (x: Input) => call("atan", x);
export const sinh = (x: Input) => call("sinh", x);
export const cosh = (x: Input) => call("cosh", x);
export const tanh = (x: Input) => call("tanh", x);
export const exp = (x: Input) => call("exp", x);
export const log = (x: Input, base?: Input) =>
  base === undefined ? call("log", x) : call("log", x, base);
export const Abs = (x: Input) => call("Abs", x);
export const sign = (x: Input) => call("sign", x);
export const floor = (x: Input) => call("floor", x);
export const ceiling = (x: Input) => call("ceiling", x);
export const factorial = (x: Input) => call("factorial", x);
