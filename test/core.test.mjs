import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Expr,
  Symbol,
  symbols,
  Rational,
  Integer,
  Add,
  Mul,
  Pow,
  sympify,
  parse,
  subs,
  latex,
  pi,
  E,
  I,
  sqrt,
  exp,
  log,
  sin,
  cos,
  tan,
  abs,
  floor,
  ceiling,
  factorial,
  Function,
  lambdify,
  N,
} from "sympy-typescript";

const [x, y] = symbols("x y");
test("decimal text, scientific notation and bigints stay exact", () => {
  assert.equal(String(Rational(42, -56)), "-3/4");
  assert.equal(String(Rational("-1.25/0.5")), "-5/2");
  assert.equal(String(parse("0.10 + .2 - 3e-1")), "0");
  assert.equal(String(parse("1/3 + 1/6")), "1/2");
  assert.equal(String(Integer(2).pow(100)), "1267650600228229401496703205376");
  assert.equal(
    String(sympify(100000000000000000003n).sub(3)),
    "100000000000000000000",
  );
  assert.throws(() => Integer(1.2), RangeError);
  assert.throws(() => sympify(Number.MAX_SAFE_INTEGER + 1), RangeError);
  assert.throws(() => sympify(NaN), TypeError);
  assert.throws(() => Rational(1, 0), /zero/);
  assert.throws(() => parse("1/(x-x)"), /zero/);
});
test("trees are immutable, commutative and combine like terms", () => {
  const f = Add(Mul(3, x), y, x, -2, 2);
  assert.ok(f instanceof Expr);
  assert.ok(f.equals("y+4*x"));
  assert.ok(x.mul(y, 2).equals(y.mul(x).mul(2)));
  assert.ok(Pow(x, 3).div(x).equals(x.pow(2)));
  assert.ok(x.sub(x).isZero);
  assert.deepEqual(f.freeSymbols.map(String), ["x", "y"]);
  assert.throws(() => {
    f.args[0] = y;
  }, TypeError);
  assert.throws(() => {
    x.name = "z";
  }, TypeError);
  assert.throws(() => x + 1, /methods/);
  assert.equal(String(Add()), "0");
  assert.equal(String(Mul()), "1");
  assert.equal(JSON.stringify({ f }), '{"f":"4*x + y"}');
});
test("symbol assumptions control principal square roots", () => {
  const a = Symbol("a", { real: true }),
    b = symbols("b", { positive: true });
  assert.equal(String(sqrt(a.pow(2))), "Abs(a)");
  assert.ok(sqrt(b.pow(2)).equals(b));
  assert.equal(String(sqrt(x.pow(2))), "sqrt(x**2)");
  assert.ok(!a.equals(Symbol("a")));
  assert.ok(parse("sqrt(a^2)", { locals: { a } }).equals(abs(a)));
  assert.throws(() => Symbol("a+b"), TypeError);
  assert.throws(() => Symbol("x", { positive: true, real: false }), TypeError);
});
test("substitution supports simultaneous maps, symbol names and subtrees", () => {
  const f = x.sub(y.mul(2));
  assert.ok(f.subs({ x: y, y: x }).equals("y-2*x"));
  assert.ok(
    subs(
      f,
      new Map([
        [x, 4],
        [y, 1],
      ]),
    ).equals(2),
  );
  assert.ok(subs(sin(x).pow(2), sin(x), y).equals("y**2"));
  assert.ok(f.equals("x-2*y"));
});
test("powers are right associative, bind tighter than signs and support negative exponents", () => {
  assert.equal(String(parse("-2^2 + 2**3**2")), "508");
  assert.equal(String(parse("(-2)**2")), "4");
  assert.equal(String(parse("x**-2")), "1/x**2");
  assert.equal(String(parse("3! + 4!")), "30");
  assert.ok(
    parse("2x + 3(x+1)", { implicitMultiplication: true })
      .expand()
      .equals("5*x+3"),
  );
  assert.equal(String(parse("sin(π/2) + θ_1")), "θ_1 + 1");
  assert.equal(String(Function("f")(x, y)), "f(x, y)");
});
test("parser rejects malformed input with clear errors", () => {
  for (const str of [
    "",
    "x+",
    "2x",
    "((x)",
    "1.2.3",
    "x=1",
    "a.b()",
    "x[0]",
    "1;2",
    "sin(,x)",
    "a ** / 2",
    "1 2",
  ])
    assert.throws(() => parse(str), SyntaxError, str);
  assert.throws(() => parse("sin(x,y)"), /argument/);
  assert.throws(() => parse("1e999999"), RangeError);
  assert.throws(
    () => parse("(".repeat(300) + "x" + ")".repeat(300)),
    /nesting/,
  );
  assert.throws(() => parse("2**999999999"), /size limit/);
});
test("elementary functions preserve exact special values", () => {
  for (const [actual, expected] of [
    [sin(pi), "0"],
    [cos(pi), "-1"],
    [sin(pi.div(6)), "1/2"],
    [cos(pi.div(4)), "sqrt(2)/2"],
    [tan(pi.div(3)), "sqrt(3)"],
    [sqrt(72), "6*sqrt(2)"],
    [sqrt(-9), "3*I"],
    [I.pow(-1), "-I"],
    [I.pow(4), "1"],
    [exp(0), "1"],
    [exp(I.mul(pi)), "-1"],
    [log(E), "1"],
    [log(1), "0"],
    [floor("-3/2"), "-2"],
    [ceiling("-3/2"), "-1"],
    [factorial(20), "2432902008176640000"],
  ])
    assert.equal(String(actual), expected);
  assert.throws(() => factorial(-2), RangeError);
});
test("plain output round trips signs, fractions, radicals and nested powers", () => {
  for (const str of [
    "1/(x*y**2)",
    "(-2)**x",
    "x**(1/y)",
    "(x**y)**z",
    "x**y**z",
    "-3*sqrt(2)/4",
    "a*(x+1)/(2*y*z)",
    "(x+2)**(-3)",
    "x - sin(x*y)**2/3",
    "cos(x)+exp(y)",
    "sqrt(1/3)",
  ]) {
    const f = parse(str);
    assert.ok(parse(String(f)).equals(f), String(f));
  }
  assert.equal(latex("x**2 + 1/3"), "x^{2} + \\frac{1}{3}");
  assert.equal(latex("sqrt(x)/y"), "\\frac{\\sqrt{x}}{y}");
  assert.equal(latex("alpha_1 + pi"), "\\alpha_{1} + \\pi");
});
test("numeric evaluation checks domains, arity and missing variables", () => {
  const fn = lambdify([x, y], "sin(x)+y**2");
  assert.equal(fn(Math.PI / 2, 3), 10);
  assert.equal(fn(0, -2), 4);
  assert.equal(N("x**2+1/4", { x: 2 }), 4.25);
  assert.equal(N("pi"), Math.PI);
  assert.throws(() => fn(2), TypeError);
  assert.throws(() => N("z"), ReferenceError);
  assert.throws(() => N("I"), /Real evaluation/);
  assert.throws(() => N("sqrt(x)", { x: -1 }), RangeError);
  assert.throws(() => lambdify([x, x], x), /distinct/);
});
test("repeated evaluation reads current bindings and validates each call", () => {
  const e = parse("sqrt(x) + 2*y");
  const bindings = { x: 9, y: 2 };
  assert.equal(e.evalf(bindings), 7);
  bindings.x = 16;
  assert.equal(N(e, bindings), 8);
  assert.equal(e.evalf({ y: -2, x: 4 }), -2);
  assert.throws(() => e.evalf({ x: 4 }), /Missing value for y/);
  assert.throws(() => e.evalf({ x: 4, y: "2" }), TypeError);
  assert.throws(() => e.evalf({ x: -4, y: 2 }), /real domain/);
  assert.equal(e.evalf(bindings), 8);
  const unsupported = I.add(x);
  assert.throws(() => unsupported.evalf(), /Missing value for x/);
  assert.throws(() => unsupported.evalf({ x: 1 }), /Real evaluation/);
});
test("exact fractions round once at the finite and subnormal boundaries", () => {
  const large = 1n << 1200n;
  assert.equal(Rational(large + 1n, 3n << 175n).evalf(), 2 ** 1023 * (4 / 3));
  assert.equal(Rational(1n, 1n << 1074n).evalf(), Number.MIN_VALUE);
  assert.equal(Rational(-1n, 1n << 1075n).evalf(), -0);
  assert.equal(Rational(3n, 1n << 1075n).evalf(), 2 * Number.MIN_VALUE);
  assert.equal(Rational(1n << 1024n, 1n).evalf(), Infinity);
  assert.equal(Rational((1n << 54n) + 3n, (1n << 54n) + 1n).evalf(), 1);
});
test("log keeps small differences from one in exact arguments", () => {
  assert.equal(N("log(1.0000000000000001)"), Math.log1p(1e-16));
  assert.equal(N("log(0.99999999999999999)"), Math.log1p(-1e-17));
  const result = N("log(1.0000000000000001, 1.0000000000000002)");
  assert.ok(Math.abs(result - 0.5) < 1e-15);
});
test("log rescales exact arguments outside the normal number range", () => {
  for (const exponent of [400, -400, -321]) {
    const expr = log(Rational("1e" + exponent));
    const expected = exponent * Math.LN10;
    assert.ok(Math.abs(expr.evalf() - expected) < 1e-12);
    const f = lambdify(x, expr.add(x));
    assert.ok(Math.abs(f(2) - (expected + 2)) < 1e-12);
  }
  assert.throws(() => N("log(-1e-400)"), /real domain/);
});
test("large equal-scale fractions, mixed radicals and negative grouped sums", () => {
  const a = 10n ** 400n;
  assert.equal(Rational(a + 1n, 2n * a + 1n).evalf(), 0.5);
  assert.ok(sqrt(2).mul(sqrt(3)).equals(sqrt(6)));
  const e = parse("-1*(x+1)");
  assert.ok(parse(String(e)).equals(e));
});
