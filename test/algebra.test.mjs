import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Rational,
  Poly,
  Symbol,
  symbols,
  parse,
  expand,
  simplify,
  factor,
  cancel,
  together,
  fraction,
  collect,
  degree,
  coeff,
  solve,
  Eq,
  linsolve,
  nsolve,
  UnsupportedOperationError,
} from "sympy-typescript";
const [x, y] = symbols("x y");
const equivalent = (a, b) =>
  assert.ok(
    simplify(parse(String(a)).sub(b)).isZero,
    String(a) + " vs " + String(b),
  );

test("expands distributively, combines terms and retains compact powers", () => {
  assert.equal(String(expand("(x+y)**3")), "x**3 + 3*x**2*y + 3*x*y**2 + y**3");
  assert.equal(String(expand("(x-2)*(x+2)")), "x**2 - 4");
  assert.equal(String(simplify("(x+1)**10")), "(x + 1)**10");
  assert.equal(String(simplify("sin(x)**2 + cos(x)**2")), "1");
  assert.equal(String(simplify("4*sin(x)**2 + 4*cos(x)**2 + y")), "y + 4");
  assert.equal(String(simplify("exp(x)*exp(-x)")), "1");
  assert.ok(simplify("(x+y)**2 - x**2-2*x*y-y**2").isZero);
});
test("factors include content, repeated roots, multivariate terms and rational coefficients", () => {
  for (const [source, expected] of [
    ["x**2 - 1", "(x-1)*(x+1)"],
    ["2*x**2+3*x+1", "(2*x+1)*(x+1)"],
    ["x**3+3*x**2+3*x+1", "(x+1)**3"],
    ["-2*x**2+4*x-2", "-2*(x-1)**2"],
    ["x**2 - y**2", "(x-y)*(x+y)"],
    ["x*y**2+x**2*y", "x*y*(x+y)"],
    ["x**2/2-1/8", "(2*x-1)*(2*x+1)/8"],
    ["x**3-1", "(x-1)*(x**2+x+1)"],
    ["x**2+1", "x**2+1"],
  ]) {
    const result = factor(source);
    assert.ok(result.equals(expected), String(result) + " vs " + expected);
    assert.ok(expand(result).equals(expand(source)), source);
  }
});
test("seeded products survive expansion, factoring and solving", () => {
  for (let a = 1; a <= 6; a++)
    for (let b = -3; b <= 3; b++) {
      const p = x.mul(a).add(b).pow(3).mul(x.sub(5)).expand();
      assert.ok(p.factor().expand().equals(p));
      const roots = solve(p, x);
      assert.equal(roots.length, 2);
      assert.ok(roots[0].equals(Rational(-b, a)));
      assert.ok(roots.every((r) => p.subs(x, r).isZero));
    }
});
test("rational transformations use common denominators and polynomial GCDs", () => {
  assert.ok(cancel("(x**3-1)/(x-1)").equals("x**2+x+1"));
  assert.ok(cancel("(x**2+2*x+1)/(x**2-1)").equals("(x+1)/(x-1)"));
  assert.ok(cancel("(2*x+2)/(4*x+4)").equals("1/2"));
  assert.ok(together("1/x+1/y").equals("(x+y)/(x*y)"));
  assert.ok(together("1/x+1/x**2").equals("(x+1)/x**2"));
  assert.deepEqual(fraction("3*x/(2*y**2)").map(String), ["3*x", "2*y**2"]);
  assert.ok(simplify("(x**2-1)/(x-1)").equals("x+1"));
});
test("Poly exposes coefficients, division, differentiation and monic GCD", () => {
  const p = new Poly("2*x**3+3*x+1", x);
  assert.equal(p.degree(), 3);
  assert.deepEqual(p.allCoeffs().map(String), ["2", "0", "3", "1"]);
  assert.ok(p.eval(2).equals(23));
  assert.ok(p.diff().asExpr().equals("6*x**2+3"));
  assert.ok(p.LC().equals(2));
  const [q, r] = p.div("x-2");
  assert.ok(q.asExpr().equals("2*x**2+4*x+11"));
  assert.ok(r.asExpr().equals(23));
  assert.ok(new Poly("x**2-1", x).gcd("x**2-2*x+1").asExpr().equals("x-1"));
  assert.equal(degree(0, x), -Infinity);
  assert.ok(coeff("(x+y)**3", x, 2).equals("3*y"));
  assert.ok(collect("a*x+b*x", x).equals("(a+b)*x"));
  assert.throws(() => new Poly("sin(x)", x), TypeError);
  assert.throws(() => p.div(0), /zero/);
  assert.throws(() => p.div(new Poly(y, y)), /same/);
});
test("solves exact equations and excludes poles", () => {
  assert.deepEqual(solve(Eq(x.pow(2), 9), x).map(String), ["-3", "3"]);
  assert.deepEqual(solve("x**2 - 3*x = 4").map(String), ["-1", "4"]);
  assert.deepEqual(solve("x**2 - 2", x).map(String), ["-sqrt(2)", "sqrt(2)"]);
  assert.deepEqual(solve("x**2+1", x).map(String), ["-I", "I"]);
  assert.deepEqual(solve("(x-3)**2", x).map(String), ["3"]);
  assert.deepEqual(solve("(x**2-1)/(x-1)", x).map(String), ["-1"]);
  assert.deepEqual(solve(7, x), []);
  assert.ok(solve("a*x+b", x)[0].equals("-b/a"));
  for (const r of solve("2*x**2-4*x+5", x))
    equivalent(parse("2*x**2-4*x+5").subs(x, r), 0);
  const z = Symbol("z", { real: true });
  assert.deepEqual(solve(z.pow(2).add(1), z), []);
  assert.throws(() => solve("x**3-x+1", x), UnsupportedOperationError);
  assert.throws(() => solve("sin(x)", x), UnsupportedOperationError);
  assert.throws(() => solve(0, x), /Every value/);
});
test("linear systems distinguish unique, free and inconsistent variables", () => {
  const strings = (system) =>
    linsolve(system, [x, y]).map((row) => row.map(String));
  assert.deepEqual(strings(["x+y=5", "2*x-y=1"]), [["2", "3"]]);
  assert.deepEqual(strings(["x+y=2", "x+y=1"]), []);
  const [[a, b]] = linsolve([Eq(x.add(y), 2)], [x, y]);
  assert.ok(a.add(b).equals(2));
  assert.ok(b.equals(y));
  assert.throws(() => linsolve(["x*y-1"], [x, y]), /linear/);
});
test("Newton iteration returns a verified root and reports failed convergence", () => {
  assert.ok(Math.abs(nsolve("cos(x) = x", x, 1) - 0.7390851332151607) < 1e-12);
  assert.throws(() => nsolve("x**2+1", x, 0), /converge/);
});
test("repeated partial fractions recombine to the original rational expression", () => {
  for (const text of [
    "1/(x**2-1)",
    "1/((x-1)**2*(x+1))",
    "(x**3+2*x+1)/((2*x+1)**2*(x-1))",
  ]) {
    const e = parse(text),
      parts = e.apart(x);
    assert.equal(parts.kind, "add");
    assert.ok(cancel(parts.sub(e)).isZero);
  }
  assert.ok(parse("1/(x*(x+1))").apart().equals("1/x-1/(x+1)"));
  assert.throws(() => parse("1/(x**2+1)").apart(x), UnsupportedOperationError);
});
test("quadratic factors, symbolic quotients and biquadratic roots stay exact", () => {
  assert.ok(factor("x**4+2*x**2+1").equals("(x**2+1)**2"));
  assert.ok(factor("x**2+2*x*y+y**2").equals("(x+y)**2"));
  assert.ok(cancel("(x**2-y**2)/(x-y)").equals("x+y"));
  assert.ok(simplify("exp(2*x)/exp(x)").equals("exp(x)"));
  assert.deepEqual(solve("x**4-5*x**2+6", x).map(String), [
    "-sqrt(3)",
    "-sqrt(2)",
    "sqrt(2)",
    "sqrt(3)",
  ]);
  const positive = Symbol("x", { positive: true });
  assert.deepEqual(solve("x**2-2", positive).map(String), ["sqrt(2)"]);
  assert.deepEqual(solve("x**2-2", Symbol("x", { integer: true })), []);
});
