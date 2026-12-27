import {
  type Expr,
  type Input,
  type Variable,
  add,
  sub,
  mul,
  div,
  pow,
  neg,
  zero,
  one,
  Rational,
  variable,
  sympify,
  inVariables,
  sqrt,
} from "./core.js";
import { gcd, lcm } from "./rational.js";

// Coefficients run from constant to leading term. [] denotes zero.
export type Coefficients = Expr[];
const maxDegree = 4096;
function trim(c: Coefficients): Coefficients {
  while (c.at(-1)?.isZero) c.pop();
  return c;
}
function sum(a: Coefficients, b: Coefficients): Coefficients {
  return trim(
    Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
      add(a[i] ?? zero, b[i] ?? zero),
    ),
  );
}
function product(a: Coefficients, b: Coefficients): Coefficients {
  if (!a.length || !b.length) return [];
  if (a.length + b.length - 2 > maxDegree)
    throw new RangeError("Polynomial degree exceeds " + maxDegree);
  const c = Array<Expr>(a.length + b.length - 1).fill(zero);
  for (let i = 0; i < a.length; i++)
    if (!a[i].isZero)
      for (let j = 0; j < b.length; j++)
        if (!b[j].isZero) c[i + j] = add(c[i + j], mul(a[i], b[j]));
  return trim(c);
}
export function polynomial(e: Expr, x: Expr): Coefficients | null {
  if (e.isZero) return [];
  if (e.equals(x)) return [zero, one];
  if (!e.has(x)) return [e];
  if (e.kind === "add" || e.kind === "mul") {
    let c: Coefficients = e.kind === "add" ? [] : [one];
    for (const child of e.args) {
      const b = polynomial(child, x);
      if (!b) return null;
      c = e.kind === "add" ? sum(c, b) : product(c, b);
    }
    return c;
  }
  if (e.kind === "pow") {
    const [base, k] = e.args;
    if (!k.isNumber || !k.isInteger || k.p < 0n) return null;
    if (k.p > BigInt(maxDegree))
      throw new RangeError("Polynomial degree exceeds " + maxDegree);
    let b = polynomial(base, x);
    if (!b) return null;
    let c = [one];
    for (let n = Number(k.p); n; n >>= 1) {
      if (n & 1) c = product(c, b);
      if (n > 1) b = product(b, b);
    }
    return c;
  }
  return null;
}
export function asExpr(c: readonly Expr[], x: Expr): Expr {
  return add(...c.map((v, i) => (v.isZero ? zero : mul(v, pow(x, i)))));
}
export function polyEval(c: readonly Expr[], point: Expr): Expr {
  let v = zero;
  for (let i = c.length - 1; i >= 0; i--) v = add(mul(v, point), c[i]);
  return v;
}
export function quotient(
  a: readonly Expr[],
  b: readonly Expr[],
): [Coefficients, Coefficients] {
  if (!b.length) throw new RangeError("Polynomial division by zero");
  const r = [...a],
    q = Array<Expr>(Math.max(0, a.length - b.length + 1)).fill(zero);
  while (r.length >= b.length) {
    const k = r.length - b.length;
    const ratio = div(r.pop()!, b[b.length - 1]);
    q[k] = ratio;
    for (let j = 0; j < b.length - 1; j++)
      r[k + j] = sub(r[k + j], mul(ratio, b[j]));
    trim(r);
  }
  return [trim(q), r];
}
export function polyGcd(a: Coefficients, b: Coefficients): Coefficients {
  if (![...a, ...b].every((v) => v.isNumber))
    throw new TypeError("Polynomial GCD expects rational coefficients");
  while (b.length) [a, b] = [b, quotient(a, b)[1]];
  return a.map((v) => div(v, a[a.length - 1]));
}
export function content(c: readonly Expr[]): Expr {
  let p = 0n,
    q = 1n;
  for (const v of c) {
    p = gcd(p, v.p);
    q = lcm(q, v.q);
  }
  return Rational(c.length && c[c.length - 1].p < 0n ? -p : p, q);
}
function divisors(n: bigint): bigint[] {
  if (n < 0n) n = -n;
  const values: bigint[] = [];
  for (let k = 1n; k * k <= n && k <= 10000n; k++) {
    if (n % k === 0n) {
      values.push(k);
      if (k * k !== n) values.push(n / k);
    }
  }
  return values;
}
// Evaluate a candidate p/q after clearing the common denominator.
function rationalRoot(c: Coefficients): Expr | undefined {
  if (c[0].isZero) return zero;
  if (c.length === 2) return div(neg(c[0]), c[1]);
  if (c.length === 3) {
    const [a, b, d] = c;
    const s = sqrt(sub(pow(b, 2), mul(4, a, d)));
    if (s.isNumber) return div(sub(neg(b), s), mul(2, d));
    return undefined;
  }
  const p = divisors(c[0].p),
    q = divisors(c[c.length - 1].p);
  let remaining = 100000;
  for (const i of p)
    for (const j of q) {
      if (--remaining < 0) return undefined;
      if (gcd(i, j) !== 1n) continue;
      for (const u of [i, -i]) {
        let v = c[c.length - 1].p,
          d = j;
        for (let k = c.length - 2; k >= 0; k--) {
          v = v * u + c[k].p * d;
          d *= j;
        }
        if (!v) return Rational(u, j);
      }
    }
  return undefined;
}

export function splitLinear(c: Coefficients): {
  scale: Expr;
  roots: Expr[];
  rest: Coefficients;
} {
  if (c.length < 2 || c.some((a) => !a.isNumber))
    return { scale: one, roots: [], rest: c };
  const roots: Expr[] = [];
  let scale = content(c);
  let rest = c.map((v) => div(v, scale));
  while (rest.length >= 2) {
    const root = rationalRoot(rest);
    if (!root) break;
    roots.push(root);
    rest = quotient(rest, [neg(root), one])[0];
    const d = content(rest);
    scale = mul(scale, d);
    rest = rest.map((v) => div(v, d));
  }
  return { scale, roots, rest };
}

/** Univariate polynomial with symbolic coefficients. */
export class Poly {
  readonly gen: Expr;
  readonly coeffs: readonly Expr[];
  constructor(input: Input, gen?: Variable) {
    const explicit = gen === undefined ? undefined : variable(gen);
    const e = inVariables(input, explicit ? [explicit] : []);
    this.gen = explicit ?? e.freeSymbols[0] ?? variable("x");
    const c = polynomial(e, this.gen);
    if (!c) throw new TypeError("Expected a polynomial in " + this.gen.name);
    this.coeffs = Object.freeze(c);
    Object.freeze(this);
  }
  degree(): number {
    return this.coeffs.length ? this.coeffs.length - 1 : -Infinity;
  }
  allCoeffs(): Expr[] {
    return this.coeffs.length ? [...this.coeffs].reverse() : [zero];
  }
  nth(n: number): Expr {
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError("Expected a nonnegative degree");
    return this.coeffs[n] ?? zero;
  }
  LC(): Expr {
    return this.coeffs.at(-1) ?? zero;
  }
  asExpr(): Expr {
    return asExpr(this.coeffs, this.gen);
  }
  eval(value: Input): Expr {
    return polyEval(this.coeffs, sympify(value));
  }
  private other(value: Input | Poly): readonly Expr[] {
    if (!(value instanceof Poly)) return new Poly(value, this.gen).coeffs;
    if (!value.gen.equals(this.gen))
      throw new TypeError("Expected the same polynomial variable");
    return value.coeffs;
  }
  div(value: Input | Poly): [Poly, Poly] {
    const [q, r] = quotient(this.coeffs, this.other(value));
    return [
      new Poly(asExpr(q, this.gen), this.gen),
      new Poly(asExpr(r, this.gen), this.gen),
    ];
  }
  gcd(value: Input | Poly): Poly {
    const c = polyGcd([...this.coeffs], [...this.other(value)]);
    return new Poly(asExpr(c, this.gen), this.gen);
  }
  diff(): Poly {
    return new Poly(
      asExpr(
        this.coeffs.slice(1).map((a, i) => mul(a, i + 1)),
        this.gen,
      ),
      this.gen,
    );
  }
  toString(): string {
    return "Poly(" + String(this.asExpr()) + ", " + this.gen.name + ")";
  }
}
export const degree = (e: Input, x?: Variable): number =>
  new Poly(e, x).degree();
export const coeff = (e: Input, x: Variable, n = 1): Expr =>
  new Poly(e, x).nth(n);
export const collect = (e: Input, x: Variable): Expr => new Poly(e, x).asExpr();
