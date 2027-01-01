import {
  type Variable,
  type Input,
  type Expr,
  variable,
  sympify,
  inVariables,
  add,
  mul,
  sub,
  div,
  pow,
  sqrt,
  neg,
  zero,
  one,
  rebuild,
  I,
  oo,
  factors,
  coefficient,
} from "./core.js";
import { sin, cos, sinh, cosh, log, atan, sign } from "./functions.js";
import {
  expand,
  fraction,
  together,
  cancel,
  apart,
  simplify,
} from "./algebra.js";
import { polynomial, asExpr, splitLinear } from "./polynomial.js";
import { UnsupportedOperationError } from "./errors.js";

export type IntegrationVariable = Variable | readonly [Variable, Input, Input];
function derivative(e: Expr, x: Expr): Expr {
  if (!e.has(x)) return zero;
  if (e.equals(x)) return one;
  const d = (v: Expr) => derivative(v, x);
  const [u, v] = e.args;
  if (e.kind === "add") return add(...e.args.map(d));
  if (e.kind === "mul")
    return add(
      ...e.args.map((factor, i) => {
        const c = d(factor);
        return c.isZero ? zero : mul(c, ...e.args.filter((_, j) => j !== i));
      }),
    );
  if (e.kind === "pow") {
    if (!v.has(x)) return mul(v, pow(u, sub(v, 1)), d(u));
    if (!u.has(x)) return mul(e, log(u), d(v));
    return mul(e, add(mul(d(v), log(u)), div(mul(v, d(u)), u)));
  }
  if (e.kind === "function" && e.args.length === 1) {
    const du = d(u);
    switch (e.name) {
      case "sin":
        return mul(du, cos(u));
      case "cos":
        return neg(mul(du, sin(u)));
      case "tan":
        return div(du, pow(cos(u), 2));
      case "asin":
        return div(du, sqrt(sub(1, pow(u, 2))));
      case "acos":
        return neg(div(du, sqrt(sub(1, pow(u, 2)))));
      case "atan":
        return div(du, add(1, pow(u, 2)));
      case "sinh":
        return mul(du, cosh(u));
      case "cosh":
        return mul(du, sinh(u));
      case "tanh":
        return div(du, pow(cosh(u), 2));
      case "exp":
        return mul(du, e);
      case "log":
        return div(du, u);
      case "Abs":
        if (u.assumptions.real) return mul(du, sign(u));
    }
  }
  throw new UnsupportedOperationError(
    "Derivative unavailable for " + String(e),
  );
}
function checkOrder(n: number) {
  if (!Number.isSafeInteger(n) || n < 0 || n > 256)
    throw new RangeError("Expected an order from 0 through 256");
}
export function diff(input: Input, gen: Variable, order = 1): Expr {
  const x = variable(gen);
  let e = inVariables(input, [x]);
  checkOrder(order);
  for (let i = 0; i < order && !e.isZero; i++) e = derivative(e, x);
  return e;
}

function primitive(e: Expr, x: Expr): Expr {
  if (!e.has(x)) return mul(e, x);
  if (e.kind === "add") return add(...e.args.map((v) => primitive(v, x)));
  if (e.kind === "mul") {
    const constant = e.args.filter((a) => !a.has(x));
    if (constant.length)
      return mul(
        ...constant,
        primitive(mul(...e.args.filter((a) => a.has(x))), x),
      );
  }
  const poly = polynomial(e, x);
  if (poly) return asExpr([zero, ...poly.map((v, i) => div(v, i + 1))], x);
  const [u, v] = e.args;
  if (e.kind === "pow" && !v.has(x)) {
    const base = polynomial(u, x);
    if (base?.length === 2) {
      if (v.equals(-1)) return div(log(u), base[1]);
      return div(pow(u, add(v, 1)), mul(base[1], add(v, 1)));
    }
    if (v.equals(-1) && u.equals(add(1, pow(x, 2)))) return atan(x);
  }
  if (e.kind === "pow" && !u.has(x)) {
    const arg = polynomial(v, x);
    if (arg?.length === 2) return div(e, mul(arg[1], log(u)));
  }
  if (e.kind === "function" && e.args.length === 1) {
    const arg = polynomial(u, x);
    if (arg?.length === 2) {
      const a = arg[1];
      switch (e.name) {
        case "sin":
          return div(neg(cos(u)), a);
        case "cos":
          return div(sin(u), a);
        case "tan":
          return div(neg(log(cos(u))), a);
        case "sinh":
          return div(cosh(u), a);
        case "cosh":
          return div(sinh(u), a);
        case "tanh":
          return div(log(cosh(u)), a);
        case "exp":
          return div(e, a);
        case "log":
          return div(sub(mul(u, log(u)), u), a);
      }
    }
  }
  if (e.kind === "mul") {
    for (const f of e.args) {
      if (!["function", "pow"].includes(f.kind)) continue;
      const t = f.args[0],
        rest = mul(...e.args.filter((a) => a !== f));
      if (f.kind === "function" && (f.name === "sin" || f.name === "cos")) {
        const df = derivative(f, x);
        if (!df.isZero) {
          const scale = div(rest, df);
          if (!scale.has(x)) return div(mul(scale, pow(f, 2)), 2);
        }
      }
      const dt = derivative(t, x);
      if (!dt.isZero) {
        const ratio = cancel(div(rest, dt), x);
        if (!ratio.has(x)) {
          if (f.kind === "pow" && !f.args[1].has(x)) {
            const k = add(f.args[1], 1);
            return mul(ratio, k.isZero ? log(t) : div(pow(t, k), k));
          }
          if (f.kind === "function" && f.args.length === 1) {
            if (f.name === "exp") return mul(ratio, f);
            if (f.name === "sin") return mul(ratio, neg(cos(t)));
            if (f.name === "cos") return mul(ratio, sin(t));
          }
        }
      }
      if (f.kind !== "function" || !["sin", "cos", "exp"].includes(f.name))
        continue;
      const p = polynomial(rest, x),
        linear = polynomial(t, x);
      if (!p || p.length > 65 || linear?.length !== 2) continue;
      // Integration by parts terminates as the polynomial degree drops.
      let term = rest,
        fn = f;
      const out: Expr[] = [];
      for (let i = 0; i < p.length; i++) {
        const antiderivative = primitive(fn, x);
        out.push(mul(term, antiderivative));
        const next = factors(antiderivative).find(
          (a) => a.kind === "function" && a.has(x),
        )!;
        term = neg(mul(derivative(term, x), div(antiderivative, next)));
        fn = next;
      }
      return add(...out);
    }
    const flat = expand(e);
    if (!flat.equals(e)) return primitive(flat, x);
  }
  const [numerator, denominator] = fraction(e);
  if (
    denominator.has(x) &&
    polynomial(denominator, x) &&
    polynomial(numerator, x)
  ) {
    const parts = apart(e, x);
    if (!parts.equals(e)) return primitive(parts, x);
  }
  throw new UnsupportedOperationError(
    "Antiderivative unavailable for " + String(e),
  );
}

function checkInterval(e: Expr, x: Expr, lo: Expr, hi: Expr): void {
  if (!e.has(x)) return;
  const [base, exponent] = e.args;
  const singular = () => {
    throw new UnsupportedOperationError(
      "The integration interval contains a singularity",
    );
  };
  if (e.kind === "function" && e.name === "tan") {
    const a = base.subs(x, lo),
      b = base.subs(x, hi);
    if (!a.freeSymbols.length && !b.freeSymbols.length) {
      const start = a.evalf() / Math.PI - 0.5,
        end = b.evalf() / Math.PI - 0.5;
      if (Math.ceil(Math.min(start, end)) <= Math.floor(Math.max(start, end)))
        singular();
    }
  }
  if (e.kind === "pow" && exponent.isNumber && exponent.p < 0n) {
    const p = polynomial(base, x);
    if (
      p &&
      p.length > 1 &&
      p.every((v) => v.isNumber) &&
      !lo.freeSymbols.length &&
      !hi.freeSymbols.length
    ) {
      const { roots, rest } = splitLinear(p);
      if (rest.length === 3) {
        const [c, b, a] = rest;
        const disc = sub(pow(b, 2), mul(4, a, c));
        if (disc.p >= 0n)
          roots.push(
            div(add(neg(b), sqrt(disc)), mul(2, a)),
            div(sub(neg(b), sqrt(disc)), mul(2, a)),
          );
      } else if (rest.length > 3)
        throw new UnsupportedOperationError(
          "Unable to determine all possible poles",
        );
      for (const z of roots) {
        const product = mul(sub(lo, z), sub(hi, z));
        const side = product.isNumber ? product.p : product.evalf();
        if (side < 0 || (side == 0 && exponent.p <= -exponent.q)) singular();
      }
    }
  }
  for (const child of e.args) checkInterval(child, x, lo, hi);
}
export function integrate(input: Input, gen: IntegrationVariable): Expr {
  const bounds =
    typeof gen === "string" || !Array.isArray(gen) ? undefined : gen;
  const x = variable(bounds ? bounds[0] : (gen as Variable));
  const e = inVariables(input, [x]);
  const result = primitive(e, x);
  if (!bounds) return result;
  const lo = sympify(bounds[1]),
    hi = sympify(bounds[2]);
  if (lo.has(x) || hi.has(x))
    throw new TypeError(
      "Integration bounds must be independent of the variable",
    );
  if (lo.equals(hi)) return zero;
  if (lo.has(oo) || hi.has(oo))
    throw new UnsupportedOperationError("Use finite integration bounds");
  checkInterval(e, x, lo, hi);
  return simplify(sub(result.subs(x, hi), result.subs(x, lo)));
}

type Direction = "+" | "-" | "±";
function infiniteLimit(e: Expr, x: Expr, negative: boolean): Expr {
  const [num, den] = fraction(together(e));
  const p = polynomial(num, x),
    q = polynomial(den, x);
  if (p && q && q.length) {
    if (p.length < q.length) return zero;
    const ratio = div(p[p.length - 1], q[q.length - 1]);
    if (p.length === q.length) return ratio;
    if (ratio.isNumber) {
      const minus =
        ratio.p < 0n !== (negative && (p.length - q.length) % 2 !== 0);
      return minus ? neg(oo) : oo;
    }
  }
  if (e.kind === "function" && e.args[0]?.equals(x)) {
    if (e.name === "exp") return negative ? zero : oo;
    if (e.name === "atan") return mul(negative ? -1 : 1, atan(one), 2);
    if (e.name === "log" && !negative) return oo;
  }
  throw new UnsupportedOperationError(
    "Infinite limit unavailable for " + String(e),
  );
}

export function limit(
  input: Input,
  gen: Variable,
  point: Input,
  direction: Direction = "+",
): Expr {
  const x = variable(gen),
    e = inVariables(input, [x]),
    a = sympify(point);
  if (a.has(x))
    throw new TypeError("Limit point must be independent of the variable");
  if (!e.has(x)) return e;
  if (a.equals(oo) || a.equals(neg(oo)))
    return infiniteLimit(e, x, a.has(oo) && coefficient(a)[0].p < 0n);
  if (direction === "±") {
    const left = limit(e, x, a, "-"),
      right = limit(e, x, a, "+");
    if (!left.equals(right))
      throw new RangeError("Left and right limits differ");
    return right;
  }
  // Only odd powers of the displacement change sign on the left.
  function leadingChange(expr: Expr): Expr {
    let d = expr;
    for (let order = 1; order <= 32; order++) {
      d = derivative(d, x);
      if (d.isZero) {
        return zero;
      }
      const value = d.subs(x, a);
      if (!value.isZero) {
        return direction === "-" && order % 2 === 1 ? neg(value) : value;
      }
    }
    throw new UnsupportedOperationError(
      "Indeterminate change near limit point",
    );
  }
  function side(expr: Expr): Expr {
    const node = rebuild(expr, expr.args.map(side));
    if (node.kind !== "function") {
      return node;
    }
    const rounding = node.name === "floor" || node.name === "ceiling";
    if (!rounding && node.name !== "Abs" && node.name !== "sign") {
      return node;
    }
    const [u] = node.args;
    if (!u.has(x)) {
      return node;
    }
    if (u.has(I) || a.has(I) || x.assumptions.real === false) {
      throw new UnsupportedOperationError(
        "Expected a real approach near the limit point",
      );
    }
    const value = u.subs(x, a);
    if (rounding && !value.isInteger) {
      if (!value.isNumber) {
        throw new UnsupportedOperationError("Indeterminate rounding boundary");
      }
      return rebuild(node, [value]);
    }
    if (!rounding && !value.isNumber) {
      return node;
    }
    const change = rounding || value.isZero ? leadingChange(u) : value;
    if (!change.isNumber) {
      throw new UnsupportedOperationError(
        "Indeterminate sign near limit point",
      );
    }
    if (node.name === "floor") {
      return change.p < 0n ? sub(value, 1) : value;
    }
    if (node.name === "ceiling") {
      return change.p > 0n ? add(value, 1) : value;
    }
    const s = sign(change);
    return node.name === "Abs" ? mul(s, u) : s;
  }
  let [p, q] = fraction(together(side(e)));
  for (let i = 0; i < 32; i++) {
    const b = q.subs(x, a);
    if (!b.isZero) return simplify(div(p.subs(x, a), b));
    const c = p.subs(x, a);
    if (!c.isZero) {
      const leading = leadingChange(q);
      if (leading.isZero) {
        break;
      }
      const ratio = div(c, leading);
      if (!ratio.isNumber) {
        break;
      }
      return ratio.p < 0n ? neg(oo) : oo;
    }
    p = derivative(p, x);
    q = derivative(q, x);
  }
  throw new UnsupportedOperationError("Limit unavailable for " + String(e));
}

/** Taylor polynomial through degree order - 1, including removable quotients. */
export function series(
  input: Input,
  gen: Variable,
  point: Input = 0,
  order = 6,
): Expr {
  checkOrder(order);
  const x = variable(gen),
    a = sympify(point);
  if (a.has(x) || a.has(oo))
    throw new TypeError(
      "Expected a finite expansion point independent of the variable",
    );
  if (order === 0) return zero;
  let [num, den] = fraction(together(inVariables(input, [x])));
  const p: Expr[] = [],
    q: Expr[] = [],
    c: Expr[] = [];
  let fact = 1n;
  for (let i = 0; i < order + 32 && c.length < order; i++) {
    const u = div(num.subs(x, a), fact),
      v = div(den.subs(x, a), fact);
    if (q.length || !v.isZero) {
      p.push(u);
      q.push(v);
      const k = c.length;
      const cross = add(...c.map((b, j) => mul(b, q[k - j])));
      c.push(div(sub(p[k], cross), q[0]));
    } else if (!u.isZero)
      throw new UnsupportedOperationError(
        "A Taylor polynomial requires a regular point",
      );
    if (c.length < order) {
      num = derivative(num, x);
      den = derivative(den, x);
      fact *= BigInt(i + 1);
    }
  }
  if (c.length !== order)
    throw new UnsupportedOperationError(
      "Could not resolve the expansion point",
    );
  return asExpr(c, sub(x, a));
}
export function summation(
  input: Input,
  bounds: readonly [Variable, Input, Input],
): Expr {
  const x = variable(bounds[0]),
    e = inVariables(input, [x]),
    a = sympify(bounds[1]),
    b = sympify(bounds[2]);
  if (!a.isNumber || !b.isNumber || !a.isInteger || !b.isInteger)
    throw new TypeError("Expected integer summation bounds");
  if (b.p - a.p > 10000n || a.p - b.p > 10000n)
    throw new RangeError("Summation exceeds 10001 terms");
  if (b.p < a.p)
    return b.p === a.p - 1n ? zero : neg(summation(e, [x, b.p + 1n, a.p - 1n]));
  const values: Expr[] = [];
  for (let i = a.p; i <= b.p; i++) values.push(e.subs(x, i));
  return add(...values);
}

export type { Direction as LimitDirection };
