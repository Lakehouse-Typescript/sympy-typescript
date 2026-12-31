import {
  type Input,
  type Expr,
  type Variable,
  sympify,
  inVariables,
  variable,
  pi,
  E,
  oo,
} from "./core.js";

const numericFunctions = new Map<string, (x: number) => number>([
  ["sin", Math.sin],
  ["cos", Math.cos],
  ["tan", Math.tan],
  ["asin", Math.asin],
  ["acos", Math.acos],
  ["atan", Math.atan],
  ["sinh", Math.sinh],
  ["cosh", Math.cosh],
  ["tanh", Math.tanh],
  ["log", Math.log],
  ["exp", Math.exp],
  ["Abs", Math.abs],
  ["sign", Math.sign],
  ["floor", Math.floor],
  ["ceiling", Math.ceil],
]);

function rationalToNumber(p: bigint, q: bigint): number {
  const a = Number(p),
    b = Number(q);
  if (Number.isSafeInteger(a) && Number.isSafeInteger(b)) return a / b;
  // Round the quotient once, including at the subnormal and overflow boundaries.
  const n = p < 0n ? -p : p;
  const sign = p < 0n ? -1 : 1;
  let exponent = n.toString(2).length - q.toString(2).length;
  if (exponent > 1024) return sign * Infinity;
  if (exponent < -1075) return sign * 0;
  if (exponent >= 0 ? n < q << BigInt(exponent) : n << BigInt(-exponent) < q)
    exponent--;
  const shift = Math.max(-1074, exponent - 52);
  const numerator = n << BigInt(Math.max(0, -shift));
  const denominator = q << BigInt(Math.max(0, shift));
  let units = numerator / denominator;
  const twiceRemainder = 2n * (numerator % denominator);
  if (
    twiceRemainder > denominator ||
    (twiceRemainder === denominator && units % 2n)
  )
    units++;
  return sign * Number(units) * 2 ** shift;
}

function logRational(p: bigint, q: bigint): number {
  if (p <= 0n) {
    return Math.log(Number(p));
  }
  // Subtract before rounding so ratios close to one retain their difference.
  const delta = p - q;
  if (2n * delta >= -q && 2n * delta <= q) {
    return Math.log1p(rationalToNumber(delta, q));
  }
  const value = rationalToNumber(p, q);
  if (Number.isFinite(value) && value >= 2 ** -1022) {
    return Math.log(value);
  }
  // Split p/q into a significand in [1/2, 2) and a power of two.
  const exponent = p.toString(2).length - q.toString(2).length;
  const scaled =
    exponent > 0
      ? rationalToNumber(p, q << BigInt(exponent))
      : rationalToNumber(p << BigInt(-exponent), q);
  return Math.log(scaled) + exponent * Math.LN2;
}

type Evaluator = (args: readonly number[]) => number;
function compile(expr: Expr, variables: readonly Expr[]): Evaluator {
  const indices = new Map(variables.map((v, i) => [v.key, i]));
  function visit(e: Expr): Evaluator {
    if (e.isNumber) {
      const n = rationalToNumber(e.p, e.q);
      return () => n;
    }
    if (e === pi) return () => Math.PI;
    if (e === E) return () => Math.E;
    if (e === oo) return () => Infinity;
    if (e.isSymbol) {
      const i = indices.get(e.key);
      if (i === undefined)
        throw new ReferenceError("Missing value for " + e.name);
      return (args) => args[i];
    }
    if (e.kind === "function" && e.name === "log" && e.args[0].isNumber) {
      const { p, q } = e.args[0];
      const value = logRational(p, q);
      return () => value;
    }
    const children = e.args.map(visit);
    if (e.kind === "add")
      return (args) => {
        let value = 0;
        for (const f of children) value += f(args);
        return value;
      };
    if (e.kind === "mul")
      return (args) => {
        let value = 1;
        for (const f of children) value *= f(args);
        return value;
      };
    if (e.kind === "pow")
      return (args) => children[0](args) ** children[1](args);
    const fn = numericFunctions.get(e.name);
    if (!fn) throw new RangeError("Real evaluation unavailable for " + e.name);
    return (args) => fn(children[0](args));
  }
  return visit(expr);
}

/** Compile once for repeated real-valued evaluation. */
export function lambdify(
  variables: Variable | readonly Variable[],
  input: Input,
): (...args: number[]) => number {
  const xs = (Array.isArray(variables) ? variables : [variables]).map(variable);
  if (new Set(xs.map((x) => x.key)).size !== xs.length)
    throw new TypeError("Expected distinct variables");
  const run = compile(inVariables(input, xs), xs);
  return (...args) => {
    if (args.length !== xs.length || args.some((x) => typeof x !== "number"))
      throw new TypeError("Expected " + xs.length + " numeric arguments");
    const value = run(args);
    if (Number.isNaN(value))
      throw new RangeError("Result is outside the real domain");
    return value;
  };
}
// Expressions are immutable. Keep their compiled code for as long as they live.
const evaluators = new WeakMap<
  Expr,
  { symbols: readonly Expr[]; run: ReturnType<typeof lambdify> }
>();

export function evaluate(
  input: Input,
  bindings: Readonly<Record<string, number>> = {},
): number {
  const e = sympify(input);
  if (e.isNumber) return rationalToNumber(e.p, e.q);
  const cached = evaluators.get(e);
  const symbols = cached?.symbols ?? e.freeSymbols;
  const args = symbols.map((x) => {
    if (!Object.hasOwn(bindings, x.name))
      throw new ReferenceError("Missing value for " + x.name);
    return bindings[x.name];
  });
  if (cached) return cached.run(...args);
  const run = lambdify(symbols, e);
  evaluators.set(e, { symbols, run });
  return run(...args);
}
