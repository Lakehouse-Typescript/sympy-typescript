import {
  type Input,
  type Variable,
  type Expr,
  sympify,
  inVariables,
  variable,
  zero,
  add,
  sub,
  mul,
  div,
  pow,
  neg,
  sqrt,
  I,
} from "./core.js";
import { simplify, fraction, together, expand } from "./algebra.js";
import { polynomial, splitLinear, type Coefficients } from "./polynomial.js";
import { UnsupportedOperationError } from "./errors.js";
import { diff } from "./calculus.js";
import { lambdify } from "./numeric.js";
import { Matrix } from "./matrix.js";

export class Equation {
  readonly lhs: Expr;
  readonly rhs: Expr;
  constructor(left: Input, right: Input = 0) {
    this.lhs = sympify(left);
    this.rhs = sympify(right);
    Object.freeze(this);
  }
  asExpr(): Expr {
    return sub(this.lhs, this.rhs);
  }
  toString(): string {
    return String(this.lhs) + " = " + String(this.rhs);
  }
  latex(): string {
    return this.lhs.latex() + " = " + this.rhs.latex();
  }
}
export const Eq = (left: Input, right: Input = 0) => new Equation(left, right);
export type EquationInput = Input | Equation;
function difference(input: EquationInput, vars: readonly Expr[] = []): Expr {
  if (input instanceof Equation) return input.asExpr();
  if (typeof input === "string" && input.includes("=")) {
    const sides = input.split(/==?/);
    if (sides.length !== 2) throw new SyntaxError("Expected one equation");
    return sub(inVariables(sides[0], vars), inVariables(sides[1], vars));
  }
  return inVariables(input, vars);
}
function polynomialRoots(c: Coefficients): Expr[] {
  if (!c.length) throw new RangeError("Every value satisfies the equation");
  if (c.length === 1) return [];
  if (c.length === 2) return [div(neg(c[0]), c[1])];
  if (c.length === 3) {
    const [d, b, a] = c;
    const discriminant = simplify(sub(pow(b, 2), mul(4, a, d)));
    const s = sqrt(discriminant);
    return [sub(neg(b), s), add(neg(b), s)].map((v) => div(v, mul(2, a)));
  }
  const { roots, rest } = splitLinear(c);
  if (rest.length === 5 && rest[1].isZero && rest[3].isZero) {
    const squares = polynomialRoots([rest[0], rest[2], rest[4]]);
    return [...roots, ...squares.flatMap((t) => [sqrt(t), neg(sqrt(t))])];
  }
  if (rest.length > 3)
    throw new UnsupportedOperationError(
      "Polynomial has an unresolved factor of degree " + (rest.length - 1),
    );
  return [...roots, ...polynomialRoots(rest)];
}
function sortRoots(a: Expr, b: Expr): number {
  if (a.isNumber && b.isNumber) {
    const delta = a.p * b.q - b.p * a.q;
    return delta < 0n ? -1 : delta > 0n ? 1 : 0;
  }
  if (
    !a.has(I) &&
    !b.has(I) &&
    !a.freeSymbols.length &&
    !b.freeSymbols.length
  ) {
    try {
      return a.evalf() - b.evalf();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

/** Exact distinct roots. A partial solution is never returned. */
export function solve(input: EquationInput, gen?: Variable): Expr[] {
  const e = difference(input, gen === undefined ? [] : [variable(gen)]);
  if (gen === undefined && e.freeSymbols.length !== 1)
    throw new TypeError("Specify the variable to solve for");
  const x = gen === undefined ? e.freeSymbols[0] : variable(gen);
  const [num, den] = fraction(together(e));
  function roots(t: Expr): Expr[] {
    if (t.kind === "mul") return t.args.flatMap(roots);
    if (t.kind === "pow" && t.args[1].isNumber && t.args[1].p > 0n)
      return roots(t.args[0]);
    const c = polynomial(t, x);
    if (!c)
      throw new UnsupportedOperationError(
        "Expected a polynomial or rational equation in " + x.name,
      );
    return polynomialRoots(c);
  }
  const out = new Map<string, Expr>();
  for (const root of roots(num)) {
    const r = simplify(root);
    if (simplify(den.subs(x, r)).isZero) continue;
    if (x.assumptions.real && r.has(I)) continue;
    if (
      x.assumptions.positive !== undefined &&
      !r.freeSymbols.length &&
      !r.has(I)
    ) {
      const positive = r.isNumber ? r.p > 0n : r.evalf() > 0;
      if (positive !== x.assumptions.positive) continue;
    }
    if (x.assumptions.integer && !r.isInteger && !r.freeSymbols.length)
      continue;
    out.set(r.key, r);
  }
  return [...out.values()].sort(sortRoots);
}

/** Solve a linear system. Rows are solutions in the requested variable order. */
export function linsolve(
  equations: readonly EquationInput[],
  gens: readonly Variable[],
): Expr[][] {
  const xs = gens.map(variable);
  if (!xs.length || new Set(xs.map((x) => x.key)).size !== xs.length)
    throw new TypeError("Expected distinct variables");
  if (!equations.length) return [xs];
  const rows = equations.map((input) => {
    let rest = expand(difference(input, xs));
    const row: Expr[] = [];
    for (const x of xs) {
      const c = polynomial(rest, x);
      if (!c || c.length > 2 || (c[1] && xs.some((y) => c[1].has(y))))
        throw new TypeError("Expected a linear system");
      row.push(c[1] ?? zero);
      rest = c[0] ?? zero;
    }
    return [...row, neg(rest)];
  });
  const [rref, pivots] = new Matrix(rows).rref();
  if (pivots.includes(xs.length)) return [];
  const solution = [...xs];
  for (let i = 0; i < pivots.length; i++) {
    const rhs = rref.get(i, xs.length);
    const free = xs.map((x, j) =>
      pivots.includes(j) ? zero : mul(x, rref.get(i, j)),
    );
    solution[pivots[i]] = sub(rhs, add(...free));
  }
  return [solution];
}

export interface NumericSolveOptions {
  tolerance?: number;
  maxSteps?: number;
}
export function nsolve(
  input: EquationInput,
  gen: Variable,
  initial: number,
  options: NumericSolveOptions = {},
): number {
  const x = variable(gen),
    e = difference(input, [x]);
  const f = lambdify(x, e),
    df = lambdify(x, diff(e, x));
  const { tolerance = 1e-12, maxSteps = 100 } = options;
  if (
    !Number.isFinite(initial) ||
    !Number.isFinite(tolerance) ||
    tolerance <= 0 ||
    !Number.isSafeInteger(maxSteps) ||
    maxSteps < 1
  )
    throw new RangeError(
      "Expected a finite start, positive tolerance and positive step count",
    );
  let value = initial;
  for (let i = 0; i <= maxSteps; i++) {
    const residual = f(value);
    if (Math.abs(residual) <= tolerance) return value;
    const derivative = df(value);
    if (!derivative || !Number.isFinite(derivative)) break;
    value -= residual / derivative;
    if (!Number.isFinite(value)) break;
  }
  throw new RangeError("Newton iteration did not converge");
}
