# SymPy TypeScript — Algebra and calculus examples

[Project overview](README.md) · [Quick start](README.md#quick-start) · [CLI](README.md#command-line) · [Features](FEATURES.md)

## Choose the form you need

Expressions are immutable. Both string input and fluent methods produce the same expression tree. JavaScript arithmetic uses methods such as `x.add(1).pow(2)`. The parser accepts `(x+1)**2` and `(x+1)^2`.

```ts
import { parse, factor, cancel, series, latex, Rational } from "sympy-typescript";

const p = parse("(x + 1)**3");
console.log(String(p.expand()));                  // x**3 + 3*x**2 + 3*x + 1
console.log(String(factor("x**2 - 1")));          // (x - 1)*(x + 1)
console.log(String(cancel("(x**2 - 1)/(x-1)"))); // x + 1
console.log(String(Rational(1, 3).add("1/6")));   // 1/2
console.log(String(series("sin(x)/x", "x", 0, 5))); // x**4/120 - x**2/6 + 1
console.log(latex("sqrt(x)/y"));                  // \frac{\sqrt{x}}{y}
```

## Reconcile repayment rows

Fineract repayment rows carry integer amounts and a currency scale. QuantLib's `repaymentCashflows(rows)` returns the same scale with bigint totals. This example checks a synthetic three-month loan with flat annual interest, then prepares the total for a PostgreSQL `NUMERIC` column.

```ts
import { Rational, fromScaledInteger, toScaledInteger, toDecimalString } from "sympy-typescript";

const report = { principalMinor: 30000n, decimalPlaces: 2 };
const scale = report.decimalPlaces;
const principal = fromScaledInteger(report.principalMinor, scale);
const interest = principal.mul(Rational("0.12"), Rational(3, 12));
const total = principal.add(interest);
console.log(toScaledInteger(interest, scale));        // 900n
console.log(toDecimalString(total, scale));           // "309.00"
console.log(toDecimalString(total.div(3), scale));    // "103.00"
console.log(toScaledInteger("103.00", scale));        // 10300n
```

The decimal text path converts directly to a bigint coefficient. Use it to read a column of decimal strings at a known scale. Exact conversion keeps cents intact even for values such as `"9007199254740993.01"`.

## Evaluate a formula at several points

Keep coefficients exact with `Rational`. Compile the expression once with `lambdify` to reuse it across a series of numeric inputs. Here the formula converts temperatures from Fahrenheit to Celsius.

```js
import { symbols, Rational, lambdify } from "sympy-typescript";

const f = symbols("f");
const celsius = f.sub(32).mul(Rational(5, 9));
const convert = lambdify(f, celsius);
console.log([32, 68, 212].map(value => convert(value))); // [0, 20, 100]
```

## Solve a system

```ts
import { Matrix, linsolve } from "sympy-typescript";

const [[x, y]] = linsolve(["2*x + y = 11", "x + 2*y = 13"], ["x", "y"]);
console.log(String(x), String(y)); // 3 5

const A = new Matrix([[2, 1], [1, 2]]);
const prices = A.solve([11, 13]);
console.log(String(A.det()));         // 3
console.log(String(A.mul(prices)));  // Matrix([[11], [13]])
```

## Evaluate a symbolic matrix

Use `evalf` to evaluate every entry at the same parameter values. The original matrix stays symbolic. With `scipy-typescript` installed, pass the resulting numeric rows straight to a solver.

```js
import { Matrix } from "sympy-typescript";
import { linalg } from "scipy-typescript";

const coefficients = new Matrix([["k", 1], [1, "k"]]);
const rows = coefficients.evalf({ k: 2 });
console.log(linalg.solve(rows, [11, 13])); // [3, 5]
console.log(String(coefficients.get(0, 0))); // k
```

## Command line

Run `npm run build` in a checkout to create `dist/cli.js`. The installed executable is `sympy-ts`. Use quotes around expressions to keep shell operators inside the argument.

```sh
node dist/cli.js diff 'sin(x**2)' x
node dist/cli.js integrate 'x**2' x 0 1
node dist/cli.js solve 'x**2 - 3*x = 4' x --json
node dist/cli.js det '[["x",2],[1,"x"]]' --latex
printf '1/(x*(x+1))\n' | node dist/cli.js apart - x
node dist/cli.js --help
```

## Local checks

```sh
npm run typecheck
npm test
npm run test:package
```

The package check installs a freshly built archive offline, checks the public declarations, runs both examples and calls the installed executable.

The optional reference suite uses Python SymPy to check factored forms and root sets, differentiate antiderivatives and compare exact matrix entries. The library itself runs in JavaScript.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'sympy>=1.12'
npm run test:parity
```

Set `PYTHON` to choose another interpreter. See [the API guide](FEATURES.md) for supported forms, return values and calculation limits.
