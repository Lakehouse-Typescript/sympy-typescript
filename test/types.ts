import {
  type Expr,
  type Input,
  type Bindings,
  type Equation,
  type Variable,
  Symbol,
  symbols,
  Rational,
  fromScaledInteger,
  toScaledInteger,
  toDecimalString,
  parse,
  diff,
  integrate,
  limit,
  series,
  solve,
  Eq,
  Matrix,
  Poly,
  jacobian,
  linsolve,
  lambdify,
  sin,
  exp,
  latex,
} from "../src/index.js";

const t: Expr = symbols("t");
const [x, y] = symbols("x y");
const [a, b] = symbols(["a", "b"] as const);
const lhs: Expr = x.pow(2).add(y).mul(Rational(1, 3));
const eq: Equation = Eq(lhs, 7);
const args: Variable[] = [x, y];
const mapping: Bindings = new Map<Variable, Input>([
  [y, 2],
  [x, a],
]);
const values: Expr[] = [
  ...solve(eq, x),
  ...linsolve([Eq(a.add(b), 1)], [a, b]).flat(),
  diff(lhs, x),
  integrate(lhs, [x, 0, 2]),
  limit("sin(t)/t", t, 0),
  series(exp(x), x, 0, 5),
  lhs.subs(mapping),
  lhs.subs({ x: 3n, y: "1/3" }),
  parse("a**2", { locals: { a: Symbol("a", { positive: true }) } }),
  new Poly(lhs, x).LC(),
];
const result: number = lambdify(args, sin(x).add(y))(1, 2);
const [rref, pivots]: [Matrix, number[]] = new Matrix([
  [x, 1],
  [0, 2],
]).rref();
const output: string = latex(jacobian(values, args));
const amount: Expr = fromScaledInteger("900719925474099301", 2);
const units: bigint = toScaledInteger(amount, 2);
const decimal: string = toDecimalString(amount, 2);
void [result, rref, pivots, output, units, decimal];
// @ts-expect-error - The coefficient is an integer, not an expression.
fromScaledInteger(amount, 2);
// @ts-expect-error - Arithmetic uses expression methods
const sum = x + y;
// @ts-expect-error - A definite integral takes a variable and two endpoints
integrate(x, [x, 1]);
// @ts-expect-error - Fractional powers take a number or symbolic expression
t.pow(false);
void sum;
