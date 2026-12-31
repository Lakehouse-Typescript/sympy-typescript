import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  Matrix,
  expand,
  factor,
  cancel,
  apart,
  simplify,
  diff,
  integrate,
  limit,
  series,
  solve,
  linsolve,
  summation,
  parse,
} from "sympy-typescript";

const cases = [];
const check = (op, input, actual, options = {}) =>
  cases.push({ op, input, actual, ...options });
let seed = 127;
function integer(lo, hi) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return lo + (seed % (hi - lo + 1));
}
for (let i = 0; i < 24; i++) {
  const a = integer(1, 9),
    b = integer(-10, 10),
    c = integer(1, 7),
    d = integer(-9, 9),
    n = integer(1, 5);
  const product = "(" + a + "*x+" + b + ")**" + n + "*(" + c + "*x+" + d + ")";
  const flat = expand(product);
  check("expand", product, flat);
  check("factor", String(flat), factor(flat));
  check("solve", String(flat), solve(flat, "x"));
  const rational = "(" + String(flat) + ")/(" + a + "*x+" + b + ")";
  check("cancel", rational, cancel(rational));
  check("diff", product, diff(product, "x", 2), { order: 2 });
  check("integrate", String(flat), integrate(flat, ["x", -2, 3]), {
    bounds: [-2, 3],
  });
  const rows = Array.from({ length: 3 }, () =>
    Array.from({ length: 3 }, () => integer(-6, 8)),
  );
  const m = new Matrix(rows);
  check("det", rows, m.det());
  check("rref", rows, m.rref()[0]);
  check("charpoly", rows, m.charpoly("x").asExpr());
  if (!m.det().isZero) check("inv", rows, m.inv());
}
for (const expr of [
  "1/(x**2-1)",
  "1/((x-1)**2*(x+1))",
  "(x**3+2*x+1)/((2*x+1)**2*(x-1))",
]) {
  check("apart", expr, apart(expr, "x"));
  check("primitive", expr, integrate(expr, "x"));
}
for (const expr of ["x**4+2*x**2+1", "x**4-4", "x**2+2*x*y+y**2"])
  check("factor", expr, factor(expr));
for (const expr of ["(x+y)**4", "(x-2*y+3)**3", "(x+y)*(x-y)", "(x+1/3)**5"])
  check("expand", expr, expand(expr));
for (const expr of [
  "sin(x)**2+cos(x)**2",
  "(x**2-1)/(x-1)",
  "1/(x+1)+1/(x-1)",
  "sqrt(72)/sqrt(2)",
  "exp(x)*exp(-x)",
  "exp(2*x)/exp(x)",
  "sqrt(2)*sqrt(3)",
])
  check("simplify", expr, simplify(expr));
for (const expr of [
  "sin(x**2)*exp(2*x)",
  "log(1+x**2)",
  "x**x",
  "sqrt(2*x+1)",
  "asin(x)",
  "tanh(x)",
  "x**2*y+sin(x*y)",
  "E**x",
  "atan(3*x)",
  "1/(1+x**2)",
])
  check("diff", expr, diff(expr, "x"), { order: 1 });
for (const expr of [
  "exp(3*x+1)",
  "cos(3*x)",
  "x**2*exp(2*x)",
  "x*sin(2*x)",
  "log(x)",
  "1/(2*x+1)",
  "sqrt(x)",
  "2*x*exp(x**2)",
  "x/(x**2+1)",
  "x**2*cos(x)",
  "1/(1+x**2)",
])
  check("primitive", expr, integrate(expr, "x"));
for (const [expr, point] of [
  ["sin(x)/x", "0"],
  ["(1-cos(x))/x**2", "0"],
  ["(exp(x)-1)/x", "0"],
  ["(x**2-1)/(x-1)", "1"],
  ["(2*x**2+1)/(3*x**2-1)", "oo"],
  ["(x+1)/x**2", "-oo"],
])
  check("limit", expr, limit(expr, "x", point), { point });
for (const expr of [
  "floor(x)",
  "ceiling(1-2*x)",
  "floor(cos(x))",
  "ceiling(Abs(x))",
  "sign(-x**4)",
  "Abs(x**3)/x**3",
  "floor(floor(x)+x)",
]) {
  for (const direction of ["-", "+"]) {
    check("limit", expr, limit(expr, "x", 0, direction), {
      point: "0",
      direction,
    });
  }
}
for (const expr of [
  "sin(x)",
  "exp(x)",
  "cos(x)",
  "log(1+x)",
  "1/(1+x)",
  "sin(x)/x",
  "(exp(x)-1)/x",
])
  check("series", expr, series(expr, "x", 0, 7));
for (const expr of [
  "x**2+1",
  "x**2-2",
  "3*x**2+2*x-6",
  "x**3-1",
  "(x**2-4)/(x-2)",
  "x**4-5*x**2+4",
  "x**4-5*x**2+6",
])
  check("solve", expr, solve(expr, "x"));
for (const eq of [
  ["2*x+3*y-12", "x-y-1"],
  ["x+y-1", "2*x+2*y-2"],
  ["x+y", "x+y-1"],
])
  check("linsolve", eq, linsolve(eq, ["x", "y"]));
for (const expr of ["x", "x**2", "x**3", "1/x"])
  check("sum", expr, summation(expr, ["x", 1, 20]));
for (const expr of [
  "2**100",
  "1/3+1/7",
  "cos(pi/6)",
  "sin(pi/4)",
  "sqrt(-27)",
  "7!",
  "3**(-5)",
])
  check("parse", expr, parse(expr));
const python =
  process.env.PYTHON ??
  (existsSync(".venv/bin/python") ? ".venv/bin/python" : "python3");
const run = spawnSync(
  python,
  [fileURLToPath(new URL("./oracle.py", import.meta.url))],
  {
    input: JSON.stringify(cases),
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 16,
  },
);
if (run.error) throw run.error;
if (run.status !== 0) throw new Error(run.stderr);
const report = JSON.parse(run.stdout);
console.log(
  report.passed +
    "/" +
    cases.length +
    " symbolic reference checks passed using SymPy " +
    report.version,
);
if (report.failed.length) {
  for (const failure of report.failed.slice(0, 20)) console.error(failure);
  process.exitCode = 1;
}
