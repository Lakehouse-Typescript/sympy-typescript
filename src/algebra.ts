import {
  type Expr,
  type Input,
  type Variable,
  one,
  zero,
  add,
  sub,
  mul,
  pow,
  sqrt,
  neg,
  div,
  coefficient,
  factors,
  terms,
  rebuild,
  variable,
  sympify,
  inVariables,
} from "./core.js";
import { UnsupportedOperationError } from "./errors.js";
import {
  asExpr,
  polyEval,
  polynomial,
  polyGcd,
  quotient,
  content,
  splitLinear,
} from "./polynomial.js";
import { cos, exp } from "./functions.js";
export { coeff, collect } from "./polynomial.js";

export function expand(input: Input): Expr {
  let budget = 100000;
  function distribute(a: Expr, b: Expr): Expr {
    const left = terms(a),
      right = terms(b);
    budget -= left.length * right.length;
    if (budget < 0)
      throw new RangeError("Expansion exceeds 100000 term products");
    const out: Expr[] = [];
    for (const x of left) for (const y of right) out.push(mul(x, y));
    return add(...out);
  }
  function visit(e: Expr): Expr {
    const args = e.args.map(visit);
    if (e.kind === "mul") return args.reduce(distribute, one);
    if (
      e.kind === "pow" &&
      args[0].kind === "add" &&
      args[1].isNumber &&
      args[1].isInteger &&
      args[1].p > 0n
    ) {
      let result = one,
        b = args[0];
      for (let k = args[1].p; k; k >>= 1n) {
        if (k & 1n) result = distribute(result, b);
        if (k > 1n) b = distribute(b, b);
      }
      return result;
    }
    return rebuild(e, args);
  }
  return visit(sympify(input));
}

export function fraction(input: Input): [Expr, Expr] {
  const top: Expr[] = [],
    bottom: Expr[] = [];
  for (const term of factors(sympify(input))) {
    if (term.isNumber) {
      top.push(sympify(term.p));
      bottom.push(sympify(term.q));
    } else if (
      term.kind === "pow" &&
      term.args[1].isNumber &&
      term.args[1].p < 0n
    )
      bottom.push(pow(term.args[0], neg(term.args[1])));
    else top.push(term);
  }
  return [mul(...top), mul(...bottom)];
}

export function together(input: Input): Expr {
  const e = sympify(input);
  if (e.kind === "pow") return pow(together(e.args[0]), e.args[1]);
  if (e.kind === "mul") return mul(...e.args.map(together));
  if (e.kind !== "add") return e;
  let num = zero,
    den = one;
  for (const term of e.args) {
    const [n, d] = fraction(together(term));
    const [left, right] = fraction(div(den, d));
    num = add(mul(num, right), mul(n, left));
    den = mul(den, right);
  }
  return div(num, den);
}

export function cancel(input: Input, gen?: Variable): Expr {
  const expr = together(
      inVariables(input, gen === undefined ? [] : [variable(gen)]),
    ),
    [num, den] = fraction(expr);
  const x = gen === undefined ? expr.freeSymbols[0] : variable(gen);
  if (!x || den.isOne) return expr;
  const a = polynomial(num, x),
    b = polynomial(den, x);
  if (!a || !b) return expr;
  if (!b.length) throw new RangeError("Division by zero polynomial");
  if ([...a, ...b].some((v) => !v.isNumber)) {
    if (b.length > 1 && b.at(-1)!.isNumber && a.length >= b.length) {
      const [result, remainder] = quotient(a, b);
      if (remainder.every((term) => expand(term).isZero))
        return asExpr(result, x);
    }
    return expr;
  }
  const g = polyGcd(a, b);
  const p = quotient(a, g)[0],
    q = quotient(b, g)[0];
  const scale = content([...p, ...q]);
  return div(
    asExpr(
      p.map((v) => div(v, scale)),
      x,
    ),
    asExpr(
      q.map((v) => div(v, scale)),
      x,
    ),
  );
}

/** Partial fractions over rational linear factors, including repeated poles. */
export function apart(input: Input, gen?: Variable): Expr {
  const e = cancel(input, gen);
  const x = gen === undefined ? e.freeSymbols[0] : variable(gen);
  if (!x) return e;
  const [num, den] = fraction(e);
  if (!den.has(x)) return e;
  const a = polynomial(num, x),
    b = polynomial(den, x);
  if (!a || !b || [...a, ...b].some((v) => !v.isNumber))
    throw new UnsupportedOperationError(
      "Partial fractions require rational polynomial coefficients",
    );
  const { roots, rest } = splitLinear(b);
  if (rest.length > 1)
    throw new UnsupportedOperationError(
      "Denominator must split into rational linear factors",
    );
  const [whole, remainder] = quotient(a, b);
  const parts = [asExpr(whole, x)];
  const poles = new Map<string, { root: Expr; count: number }>();
  for (const root of roots) {
    const pole = poles.get(root.key);
    if (pole) pole.count++;
    else poles.set(root.key, { root, count: 1 });
  }
  for (const { root, count } of poles.values()) {
    const linear = [neg(root), one];
    let d = b,
      n = remainder;
    for (let i = 0; i < count; i++) d = quotient(d, linear)[0];
    const value = polyEval(d, root);
    // Subtract the highest pole term, then divide out its vanishing factor.
    for (let i = count; i > 0; i--) {
      const c = div(polyEval(n, root), value);
      if (!c.isZero) parts.push(div(c, pow(sub(x, root), i)));
      const difference = Array.from(
        { length: Math.max(n.length, d.length) },
        (_, j) => sub(n[j] ?? zero, mul(c, d[j] ?? zero)),
      );
      n = quotient(difference, linear)[0];
    }
  }
  return add(...parts);
}

function exactSquareRoot(e: Expr): Expr | undefined {
  if (e.isNumber) {
    const s = sqrt(e);
    if (s.isNumber) return s;
  }
  if (
    e.kind === "pow" &&
    e.args[1].isNumber &&
    e.args[1].isInteger &&
    e.args[1].p % 2n === 0n
  )
    return pow(e.args[0], e.args[1].p / 2n);
  if (e.kind === "mul") {
    const roots = e.args.map(exactSquareRoot);
    if (roots.every((r) => r !== undefined)) return mul(...roots);
  }
  return undefined;
}
function commonFactor(e: Expr): Expr {
  const items = e.args.map((term) => coefficient(term));
  const numeric = content(items.map(([c]) => c));
  const result: Expr[] = [numeric.p < 0n ? neg(numeric) : numeric];
  for (const term of factors(items[0][1])) {
    if (term.isOne) continue;
    const base = term.kind === "pow" ? term.args[0] : term;
    let min: bigint | undefined;
    for (const [, rest] of items) {
      const power = factors(rest).find(
        (f) => f.equals(base) || (f.kind === "pow" && f.args[0].equals(base)),
      );
      const n = power?.kind === "pow" ? power.args[1] : power ? one : zero;
      if (!n.isNumber || !n.isInteger || n.p <= 0n) {
        min = 0n;
        break;
      }
      if (min === undefined || min > n.p) min = n.p;
    }
    if (min) result.push(pow(base, min));
  }
  return mul(...result);
}

export function factor(input: Input, gen?: Variable): Expr {
  const e = inVariables(input, gen === undefined ? [] : [variable(gen)]);
  if (e.kind === "mul") return mul(...e.args.map((a) => factor(a, gen)));
  if (e.kind === "pow" && e.args[1].isNumber && e.args[1].isInteger)
    return pow(factor(e.args[0], gen), e.args[1]);
  if (e.kind !== "add") return e;
  const x = gen === undefined ? e.freeSymbols[0] : variable(gen);
  if (x) {
    const c = polynomial(e, x);
    if (c && c.every((v) => v.isNumber)) {
      const { scale, roots, rest } = splitLinear(c);
      // Repeated or distinct quadratic factors can survive rational-root extraction.
      let tail = asExpr(rest, x);
      if (rest.length >= 5 && rest.every((v, i) => i % 2 === 0 || v.isZero)) {
        const squares = rest.filter((_, i) => i % 2 === 0);
        tail = factor(asExpr(squares, x), x).subs(x, pow(x, 2));
      }
      // Clear the root denominators so the factors have integer coefficients.
      return mul(
        div(scale, mul(...roots.map((r) => r.q))),
        ...roots.map((r) => sub(mul(r.q, x), r.p)),
        tail,
      );
    }
    if (
      c?.length === 3 &&
      c[2].isOne &&
      expand(sub(pow(c[1], 2), mul(4, c[0]))).isZero
    ) {
      return pow(add(x, div(c[1], 2)), 2);
    }
  }
  const common = commonFactor(e);
  if (!common.isOne)
    return mul(common, factor(add(...e.args.map((t) => div(t, common))), gen));
  if (e.args.length === 2) {
    for (const [a, b] of [e.args, [e.args[1], e.args[0]]]) {
      const s = exactSquareRoot(a),
        t = exactSquareRoot(neg(b));
      if (s && t) return mul(factor(sub(s, t), gen), factor(add(s, t), gen));
    }
  }
  return e;
}

function trigIdentity(e: Expr): Expr {
  if (e.kind !== "add") return e;
  const terms = [...e.args];
  for (let i = 0; i < terms.length; i++) {
    for (const f of factors(terms[i])) {
      if (f.kind !== "pow" || !f.args[1].equals(2)) continue;
      const fn = f.args[0];
      if (fn.kind !== "function" || fn.name !== "sin") continue;
      const rest = div(terms[i], f);
      const peer = mul(rest, pow(cos(fn.args[0]), 2));
      const j = terms.findIndex((t) => t.equals(peer));
      if (j < 0) continue;
      terms[i] = rest;
      terms[j] = zero;
      break;
    }
  }
  return add(...terms);
}

export function trigsimp(input: Input): Expr {
  const e = sympify(input);
  return trigIdentity(rebuild(e, e.args.map(trigsimp)));
}
function cost(e: Expr): number {
  return 1 + e.args.reduce((v, c) => v + cost(c), 0);
}
function basic(e: Expr): Expr {
  const a = trigIdentity(rebuild(e, e.args.map(basic)));
  if (
    a.kind === "pow" &&
    a.args[0].kind === "function" &&
    a.args[0].name === "exp" &&
    a.args[1].isInteger
  )
    return exp(mul(a.args[0].args[0], a.args[1]));
  if (a.kind === "mul") {
    const powers = a.args.filter(
      (v) => v.kind === "function" && v.name === "exp",
    );
    if (powers.length > 1)
      return mul(
        ...a.args.filter((v) => !powers.includes(v)),
        exp(add(...powers.map((v) => v.args[0]))),
      );
  }
  return a;
}
export function simplify(input: Input): Expr {
  const a = basic(sympify(input));
  if (a.args.length === 0) return a;
  let best = a;
  function consider(e: Expr) {
    if (
      cost(e) < cost(best) ||
      (cost(e) === cost(best) && e.toString().length < best.toString().length)
    )
      best = e;
  }
  // Expansion is an optional candidate. Keep compact powers symbolic for large inputs.
  try {
    const rational = cancel(a);
    consider(rational);
    const flat = basic(expand(rational));
    consider(flat);
    if (flat.kind === "add") consider(factor(flat));
  } catch (error) {
    if (!(error instanceof RangeError) || !error.message.includes("exceeds"))
      throw error;
  }
  return best;
}
