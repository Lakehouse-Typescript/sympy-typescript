import {
  decimal,
  plus,
  reduce,
  splitSquare,
  times,
  type Fraction,
  type Scalar,
} from "./rational.js";
import { parse } from "./parse.js";
import { render } from "./print.js";
import { call } from "./functions.js";
import { evaluate } from "./numeric.js";
import {
  expand,
  factor,
  simplify,
  cancel,
  apart,
  collect,
  coeff,
} from "./algebra.js";
import {
  diff,
  integrate,
  limit,
  series,
  type IntegrationVariable,
} from "./calculus.js";

export type Input = Expr | Scalar;
export type Variable = Expr | string;
export type Bindings =
  Readonly<Record<string, Input>> | ReadonlyMap<Variable, Input>;
export type Kind =
  "number" | "constant" | "symbol" | "add" | "mul" | "pow" | "function";
export interface Assumptions {
  real?: boolean;
  positive?: boolean;
  integer?: boolean;
}

/** Immutable scalar expression. Use the factories to construct canonical nodes. */
export class Expr {
  readonly key: string;
  readonly args: readonly Expr[];
  readonly assumptions: Readonly<Assumptions>;
  private constructor(
    readonly kind: Kind,
    readonly name: string,
    args: readonly Expr[],
    private readonly fraction?: Fraction,
    assumptions: Assumptions = {},
  ) {
    this.args = Object.freeze([...args]);
    this.assumptions = Object.freeze({ ...assumptions });
    if (fraction) Object.freeze(fraction);
    this.key =
      kind +
      ":" +
      name +
      (kind === "symbol" ? JSON.stringify(assumptions) : "") +
      "(" +
      args.map((a) => a.key).join(",") +
      ")";
    Object.freeze(this);
  }
  /** @internal */
  static node(
    kind: Kind,
    name: string,
    args: readonly Expr[] = [],
    value?: Fraction,
    assumptions?: Assumptions,
  ): Expr {
    return new Expr(kind, name, args, value, assumptions);
  }
  get p(): bigint {
    if (!this.fraction) throw new TypeError("Expected a rational number");
    return this.fraction.p;
  }
  get q(): bigint {
    if (!this.fraction) throw new TypeError("Expected a rational number");
    return this.fraction.q;
  }
  get isNumber(): boolean {
    return this.kind === "number";
  }
  get isInteger(): boolean {
    return this.isNumber ? this.q === 1n : this.assumptions.integer === true;
  }
  get isZero(): boolean {
    return this.isNumber && this.p === 0n;
  }
  get isOne(): boolean {
    return this.isNumber && this.p === this.q;
  }
  get isSymbol(): boolean {
    return this.kind === "symbol";
  }
  get freeSymbols(): Expr[] {
    const set = new Map<string, Expr>();
    const visit = (e: Expr) => {
      if (e.isSymbol) set.set(e.key, e);
      else e.args.forEach(visit);
    };
    visit(this);
    return [...set.values()].sort(compare);
  }
  has(value: Input): boolean {
    const expr = sympify(value);
    return this.key === expr.key || this.args.some((a) => a.has(expr));
  }
  equals(value: Input): boolean {
    return this.key === sympify(value).key;
  }
  add(...values: Input[]): Expr {
    return add(this, ...values);
  }
  sub(value: Input): Expr {
    return sub(this, value);
  }
  mul(...values: Input[]): Expr {
    return mul(this, ...values);
  }
  div(value: Input): Expr {
    return div(this, value);
  }
  neg(): Expr {
    return neg(this);
  }
  pow(value: Input): Expr {
    return pow(this, value);
  }
  sqrt(): Expr {
    return sqrt(this);
  }
  expand(): Expr {
    return expand(this);
  }
  simplify(): Expr {
    return simplify(this);
  }
  factor(variable?: Variable): Expr {
    return factor(this, variable);
  }
  cancel(variable?: Variable): Expr {
    return cancel(this, variable);
  }
  apart(variable?: Variable): Expr {
    return apart(this, variable);
  }
  collect(variable: Variable): Expr {
    return collect(this, variable);
  }
  coeff(variable: Variable, n = 1): Expr {
    return coeff(this, variable, n);
  }
  diff(variable: Variable, order = 1): Expr {
    return diff(this, variable, order);
  }
  integrate(variable: IntegrationVariable): Expr {
    return integrate(this, variable);
  }
  limit(
    variable: Variable,
    point: Input,
    direction: "+" | "-" | "±" = "+",
  ): Expr {
    return limit(this, variable, point, direction);
  }
  series(variable: Variable, point: Input = 0, order = 6): Expr {
    return series(this, variable, point, order);
  }
  subs(mapping: Bindings): Expr;
  subs(target: Input, value: Input): Expr;
  subs(target: Input | Bindings, value?: Input): Expr {
    return value === undefined
      ? subs(this, target as Bindings)
      : subs(this, target as Input, value);
  }
  evalf(bindings: Readonly<Record<string, number>> = {}): number {
    return evaluate(this, bindings);
  }
  toString(): string {
    return render(this, false);
  }
  toJSON(): string {
    return this.toString();
  }
  latex(): string {
    return render(this, true);
  }
  [Symbol.toPrimitive](hint: string): string {
    if (hint !== "string")
      throw new TypeError(
        "Use expression methods for arithmetic, or evalf() for numeric values",
      );
    return this.toString();
  }
}

function rationalNode(value: Fraction): Expr {
  return Expr.node(
    "number",
    value.q === 1n ? String(value.p) : value.p + "/" + value.q,
    [],
    value,
  );
}
export function Rational(n: Scalar, d: Scalar = 1n): Expr {
  if (typeof n === "string" && n.includes("/") && d === 1n) {
    const parts = n.split("/");
    if (parts.length !== 2)
      throw new TypeError("Expected numerator/denominator");
    return Rational(parts[0], parts[1]);
  }
  const a = decimal(n);
  if (d === 1n) return rationalNode(a);
  const b = decimal(d);
  return rationalNode(reduce(a.p * b.q, a.q * b.p));
}
export function Integer(n: Scalar): Expr {
  const value = decimal(n);
  if (value.q !== 1n) throw new RangeError("Expected an integer");
  return rationalNode(value);
}
export const zero = Integer(0),
  one = Integer(1),
  minusOne = Integer(-1),
  half = Rational(1, 2);
export const pi = Expr.node("constant", "pi"),
  E = Expr.node("constant", "E"),
  I = Expr.node("constant", "I"),
  oo = Expr.node("constant", "oo");

export const identifier = /^[\p{L}_][\p{L}\p{N}_]*$/u;
export function symbol(name: string, assumptions: Assumptions = {}): Expr {
  if (!identifier.test(name))
    throw new TypeError("Expected a symbol name, received " + name);
  if (
    assumptions.real === false &&
    (assumptions.positive || assumptions.integer)
  )
    throw new TypeError("Positive and integer symbols are real");
  const normalized: Assumptions = {};
  if (
    assumptions.real !== undefined ||
    assumptions.positive ||
    assumptions.integer
  )
    normalized.real = assumptions.real ?? true;
  if (assumptions.integer !== undefined)
    normalized.integer = assumptions.integer;
  if (assumptions.positive !== undefined)
    normalized.positive = assumptions.positive;
  return Expr.node("symbol", name, [], undefined, normalized);
}

type SymbolsFor<S extends string> = string extends S
  ? Expr | Expr[]
  : S extends `${string}${" " | "," | "\n" | "\t"}${string}`
    ? Expr[]
    : Expr;
export function symbols<S extends string>(
  names: S,
  assumptions?: Assumptions,
): SymbolsFor<S>;
export function symbols(
  names: readonly string[],
  assumptions?: Assumptions,
): Expr[];
export function symbols(
  names: string | readonly string[],
  assumptions?: Assumptions,
): Expr | Expr[] {
  if (typeof names !== "string")
    return names.map((name) => symbol(name, assumptions));
  if (!/[,\s]/.test(names)) return symbol(names, assumptions);
  return names
    .trim()
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((n) => symbol(n, assumptions));
}
export function variable(v: Variable): Expr {
  const x = typeof v === "string" ? symbol(v) : v;
  if (!x.isSymbol) throw new TypeError("Expected a symbol as the variable");
  return x;
}
export function sympify(value: Input): Expr {
  if (value instanceof Expr) return value;
  if (typeof value === "string") return parse(value);
  if (typeof value === "number" || typeof value === "bigint")
    return Rational(value);
  throw new TypeError("Expected an expression, number, bigint or string");
}
// Resolve names in text to the caller's symbols, including their assumptions.
export function inVariables(value: Input, vars: readonly Expr[]): Expr {
  if (typeof value !== "string" || !vars.length) return sympify(value);
  return parse(value, {
    locals: Object.fromEntries(vars.map((x) => [x.name, x])),
  });
}
export function compare(a: Expr, b: Expr): number {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}
export const terms = (e: Expr): readonly Expr[] =>
  e.kind === "add" ? e.args : [e];
export const factors = (e: Expr): readonly Expr[] =>
  e.kind === "mul" ? e.args : [e];

export function coefficient(e: Expr): [Expr, Expr] {
  if (e.isNumber) return [e, one];
  if (e.kind === "mul" && e.args[0].isNumber)
    return [e.args[0], product(e.args.slice(1))];
  return [one, e];
}
function product(items: readonly Expr[]): Expr {
  return items.length === 0
    ? one
    : items.length === 1
      ? items[0]
      : Expr.node("mul", "", items);
}
export function add(...inputs: Input[]): Expr {
  const sums = new Map<string, { base: Expr; coeff: Fraction }>();
  for (const input of inputs)
    for (const term of terms(sympify(input))) {
      const [c, base] = coefficient(term);
      const entry = sums.get(base.key);
      if (entry) entry.coeff = plus(entry.coeff, c);
      else sums.set(base.key, { base, coeff: { p: c.p, q: c.q } });
    }
  const result: Expr[] = [];
  for (const { base, coeff } of sums.values()) {
    if (coeff.p)
      result.push(
        coeff.p === coeff.q
          ? base
          : base.isOne
            ? rationalNode(coeff)
            : product([rationalNode(coeff), ...factors(base)]),
      );
  }
  if (result.length === 0) return zero;
  if (result.length === 1) return result[0];
  return Expr.node("add", "", result.sort(compare));
}
export function neg(value: Input): Expr {
  const e = sympify(value);
  if (e.kind === "add") return add(...e.args.map(neg));
  return mul(minusOne, e);
}
export const sub = (a: Input, b: Input): Expr => add(a, neg(b));
export const div = (a: Input, b: Input): Expr => mul(a, pow(b, minusOne));

export function mul(...inputs: Input[]): Expr {
  let c: Fraction = { p: 1n, q: 1n };
  const powers = new Map<string, { base: Expr; exp: Expr }>();
  for (const input of inputs)
    for (const factor of factors(sympify(input))) {
      if (factor.isNumber) {
        c = times(c, factor);
        continue;
      }
      const [base, exp] = factor.kind === "pow" ? factor.args : [factor, one];
      const prev = powers.get(base.key);
      if (prev) prev.exp = add(prev.exp, exp);
      else powers.set(base.key, { base, exp });
    }
  if (!c.p) return zero;
  const result: Expr[] = [];
  for (const { base, exp } of powers.values()) {
    const term = pow(base, exp);
    for (const item of factors(term)) {
      if (item.isNumber) c = times(c, item);
      else result.push(item);
    }
  }
  const radicals = result.filter(
    (f) => f.kind === "pow" && f.args[0].isNumber && f.args[1].equals(half),
  );
  if (radicals.length > 1) {
    const radicand = radicals.reduce((n, r) => n * r.args[0].p, 1n);
    const [scale, remainder] = splitSquare(radicand);
    c = times(c, { p: scale, q: 1n });
    for (const r of radicals) result.splice(result.indexOf(r), 1);
    if (remainder !== 1n)
      result.push(Expr.node("pow", "", [Integer(remainder), half]));
  }
  result.sort(compare);
  if (c.p !== c.q) result.unshift(rationalNode(c));
  return product(result);
}
function root(e: Expr): Expr {
  if (!e.isNumber) return Expr.node("pow", "", [e, half]);
  if (e.p < 0n) return mul(I, root(neg(e)));
  const [a, b] = splitSquare(e.p * e.q);
  const scale = Rational(a, e.q);
  if (b === 1n) return scale;
  const radical = Expr.node("pow", "", [Integer(b), half]);
  return scale.isOne ? radical : product([scale, radical]);
}
export const sqrt = (value: Input): Expr => pow(value, half);
export function pow(value: Input, power: Input): Expr {
  const a = sympify(value),
    b = sympify(power);
  if (b.isZero || a.isOne) return one;
  if (b.isOne) return a;
  if (a.isZero && b.isNumber) {
    if (b.p < 0n) throw new RangeError("Division by zero");
    return zero;
  }
  if (b.isNumber && b.q === 1n) {
    if (a.isNumber) {
      const k = b.p < 0n ? -b.p : b.p;
      if (
        k * BigInt(Math.max(a.p.toString(2).length, a.q.toString(2).length)) >
        4000000n
      )
        throw new RangeError("Exact power exceeds the size limit");
      return b.p < 0n
        ? Rational(a.q ** k, a.p ** k)
        : Rational(a.p ** k, a.q ** k);
    }
    if (a === I)
      return [one, I, minusOne, neg(I)][Number(((b.p % 4n) + 4n) % 4n)];
    if (a.kind === "pow") return pow(a.args[0], mul(a.args[1], b));
    if (a.kind === "mul") return mul(...a.args.map((t) => pow(t, b)));
  }
  if (b.equals(half)) {
    if (a.kind === "pow" && a.args[1].equals(2)) {
      const base = a.args[0];
      if (base.assumptions.positive) return base;
      if (base.assumptions.real) return call("Abs", base);
    }
    return root(a);
  }
  if (a.isNumber && b.isNumber && b.q === 2n) {
    const k = (b.p - 1n) / 2n;
    return mul(pow(a, k), root(a));
  }
  return Expr.node("pow", "", [a, b]);
}

export function rebuild(e: Expr, args: readonly Expr[]): Expr {
  if (args.every((a, i) => a === e.args[i])) return e;
  switch (e.kind) {
    case "add":
      return add(...args);
    case "mul":
      return mul(...args);
    case "pow":
      return pow(args[0], args[1]);
    case "function":
      return call(e.name, ...args);
    default:
      return e;
  }
}

/** Replacements are simultaneous. Each original subtree is visited once. */
export function subs(input: Input, mapping: Bindings): Expr;
export function subs(input: Input, target: Input, value: Input): Expr;
export function subs(
  input: Input,
  target: Input | Bindings,
  value?: Input,
): Expr {
  const byKey = new Map<string, Expr>(),
    byName = new Map<string, Expr>();
  if (
    value !== undefined &&
    typeof target === "string" &&
    identifier.test(target) &&
    !["E", "I", "pi", "π", "oo"].includes(target)
  )
    byName.set(target, sympify(value));
  else if (value !== undefined)
    byKey.set(sympify(target as Input).key, sympify(value));
  else if (target instanceof Map) {
    for (const [k, v] of target) byKey.set(sympify(k).key, sympify(v));
  } else if (
    typeof target === "object" &&
    target !== null &&
    !(target instanceof Expr)
  ) {
    for (const [k, v] of Object.entries(target)) byName.set(k, sympify(v));
  } else
    throw new TypeError("Provide substitutions or a target and replacement");
  function visit(e: Expr): Expr {
    const replacement =
      byKey.get(e.key) ?? (e.isSymbol ? byName.get(e.name) : undefined);
    return replacement ?? rebuild(e, e.args.map(visit));
  }
  return visit(sympify(input));
}
