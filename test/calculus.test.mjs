import { test } from "node:test";
import assert from "node:assert/strict";
import {
  symbols,
  diff,
  integrate,
  series,
  limit,
  summation,
  parse,
  oo,
  pi,
  UnsupportedOperationError,
} from "sympy-typescript";
const [x, y] = symbols("x,y");
test("product, chain and variable power rules compose", () => {
  for (const [input, expected] of [
    ["sin(x**2)", "2*x*cos(x**2)"],
    ["log(2*x)", "1/x"],
    ["x**x", "x**x*(1+log(x))"],
    ["x**3*y+y**2", "3*x**2*y"],
    ["exp(x)*cos(x)", "exp(x)*cos(x)-exp(x)*sin(x)"],
    ["(x**2+1)**3", "6*x*(x**2+1)**2"],
    ["atan(2*x)", "2/(1+4*x**2)"],
    ["2**x", "2**x*log(2)"],
  ])
    assert.ok(
      diff(input, x).equals(expected),
      String(diff(input, x)) + " vs " + expected,
    );
  assert.ok(diff("x**5", x, 3).equals("60*x**2"));
  assert.ok(diff("x**2*y**3", x).diff(y).equals("6*x*y**2"));
  assert.ok(diff("x+y", x, 0).equals("x+y"));
  assert.throws(() => diff(x, x, -1), RangeError);
});
test("differentiating elementary primitives reproduces their integrands", () => {
  for (const expr of [
    "3*x**4+x**2+2",
    "1/x",
    "x**(-3)",
    "sqrt(x)",
    "log(x)",
    "1/(1+x**2)",
    "sin(2*x+1)",
    "cos(3*x)",
    "exp(x)",
    "x*exp(x)",
    "x**2*sin(3*x)",
    "x*cos(x)",
    "x/(x**2+1)",
    "2*x*exp(x**2)",
    "2*x*cos(x**2)",
    "x**y",
    "2**x",
  ]) {
    const primitive = integrate(expr, x);
    assert.ok(
      primitive.diff(x).sub(expr).simplify().isZero,
      expr + " -> " + String(primitive),
    );
  }
  assert.throws(() => integrate("exp(-x**2)", x), UnsupportedOperationError);
});
test("definite integrals handle exact endpoints and flag singular intervals", () => {
  assert.ok(integrate("x**2", [x, 0, 1]).equals("1/3"));
  assert.ok(integrate("sin(x)", [x, 0, pi]).equals(2));
  assert.ok(integrate("2*x*y", [x, 0, 2]).equals("4*y"));
  assert.ok(integrate("3*x**2", [x, 1, 0]).equals(-1));
  assert.throws(() => integrate("1/x", [x, -1, 1]), /singularity/);
  assert.throws(() => integrate("1/x", [x, 1, oo]), /finite/);
  assert.throws(() => integrate(x, [x, 1, x]), /independent/);
});
test("one-sided limits, removable quotients and rational functions at infinity", () => {
  assert.ok(limit("sin(x)/x", x, 0).equals(1));
  assert.ok(limit("(1-cos(x))/x**2", x, 0).equals("1/2"));
  assert.ok(limit("(x**2-4)/(x-2)", x, 2).equals(4));
  assert.ok(limit("1/x", x, 0, "-").equals("-oo"));
  assert.ok(limit("1/x**2", x, 0, "±").equals(oo));
  assert.ok(limit("Abs(x)/x", x, 0, "-").equals(-1));
  assert.throws(() => limit("Abs(x)/x", x, 0, "±"), /differ/);
  assert.ok(limit("(3*x**2+2)/(2*x**2-1)", x, oo).equals("3/2"));
  assert.ok(limit("x**3-1", x, "-oo").equals("-oo"));
  assert.ok(limit("1/x", x, oo).isZero);
});
test("floor and ceiling use the side of approach at integer boundaries", () => {
  for (const [expr, point, left, right] of [
    ["floor(x)", 0, -1, 0],
    ["ceiling(x)", 0, 0, 1],
    ["floor(1-2*x)", 2, -3, -4],
    ["ceiling(1-2*x)", 2, -2, -3],
    ["floor(1+x/10**400)", 0, 0, 1],
    ["ceiling(exp(x))", 0, 1, 2],
  ]) {
    assert.ok(limit(expr, x, point, "-").equals(left), expr);
    assert.ok(limit(expr, x, point).equals(right), expr);
    assert.throws(() => limit(expr, x, point, "±"), /differ/, expr);
  }
  assert.ok(limit("floor(x)", x, "-1/2", "±").equals(-1));
  assert.ok(limit("ceiling(x)", x, "-1/2", "±").isZero);
});
test("one-sided limits use the first nonzero change and resolve inner functions first", () => {
  for (const [expr, expected] of [
    ["floor(1-x**2)", 0],
    ["ceiling(x**2)", 1],
    ["floor(cos(x))", 0],
    ["ceiling(x**32)", 1],
    ["sign(-x**4)", -1],
    ["ceiling(Abs(x))", 1],
    ["floor(x+1/2)/x", 0],
    ["(Abs(2+x)-2)/x", 1],
  ]) {
    assert.ok(limit(expr, x, 0, "±").equals(expected), expr);
  }
  assert.ok(limit("Abs(x**3)/x**3", x, 0, "-").equals(-1));
  assert.ok(limit("Abs(x**3)/x**3", x, 0, "+").equals(1));
  assert.ok(limit("floor(floor(x)+x)", x, 0, "-").equals(-2));
  assert.ok(limit("ceiling(x)/x", x, 0, "+").equals(oo));
  assert.ok(limit("ceiling(x)/x", x, 0, "-").isZero);
});
test("one-sided limits reject unresolved changes and complex approaches", () => {
  for (const expr of [
    "floor(y*x+x**2)",
    "ceiling(x+y)",
    "sign(x**33)",
    "(Abs(1+I*x)-1)/x",
    "(sign(1+I*x)-1)/x",
  ]) {
    assert.throws(() => limit(expr, x, 0), UnsupportedOperationError, expr);
  }
});
test("series returns coefficients through order minus one, including removable quotients", () => {
  assert.ok(series("sin(x)", x, 0, 6).equals("x-x**3/6+x**5/120"));
  assert.ok(series("sin(x)/x", x, 0, 5).equals("1-x**2/6+x**4/120"));
  assert.ok(series("1/(1-x)", x, 0, 4).equals("1+x+x**2+x**3"));
  assert.ok(
    series("log(x)", x, 1, 3)
      .expand()
      .equals(parse("(x-1)-(x-1)**2/2").expand()),
  );
  assert.throws(() => series("1/x", x), /regular point/);
});
test("finite sums include endpoints and respect reverse bounds", () => {
  assert.ok(summation("x**2", [x, 1, 10]).equals(385));
  assert.ok(summation("x*y", [x, 1, 3]).equals("6*y"));
  assert.ok(summation("x", [x, 5, 1]).equals(-9));
  assert.ok(summation("x", [x, 1, 0]).isZero);
  assert.throws(() => summation(x, [x, 0, 100000]), RangeError);
});
test("rational primitives, trigonometric poles and integrable endpoints", () => {
  for (const text of [
    "sin(x)*cos(x)",
    "1/(x**2-1)",
    "1/((x-1)**2*(x+1))",
    "(x+1)/(x-3)",
  ]) {
    assert.ok(integrate(text, x).diff(x).sub(text).simplify().isZero, text);
  }
  assert.ok(integrate("1/sqrt(x)", [x, 0, 1]).equals(2));
  assert.throws(() => integrate("tan(x)", [x, 0, pi]), /singularity/);
  assert.throws(() => integrate("1/(x**2-1)", [x, 0, 2]), /singularity/);
  assert.throws(() => integrate("x/(x**2-2)", [x, -2, 2]), /singularity/);
  const t = symbols("t", { positive: true });
  assert.ok(diff("t**2", t).equals(t.mul(2)));
  assert.ok(integrate("t", t).equals(t.pow(2).div(2)));
});
