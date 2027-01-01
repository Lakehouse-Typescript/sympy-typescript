# Symbolic math API

[Project overview](README.md) · [Quick start](README.md#quick-start) · [CLI](README.md#command-line) · [Guide](GUIDE.md)

[Building expressions](#building-expressions) · [Inspect, transform and evaluate](#inspect-transform-and-evaluate) · [Algebra](#algebra) · [Calculus and equations](#calculus-and-equations) · [Linear algebra](#linear-algebra) · [Calculation limits](#calculation-limits)

Version 0.1.0 implements a focused set of [SymPy's introductory workflows](https://docs.sympy.org/latest/tutorials/intro-tutorial/index.html) in native TypeScript. This guide describes the behavior of this package. Use the exported functions or the corresponding methods on `Expr`.

## Building expressions

| API | Result |
| --- | --- |
| `symbol("x")`, `Symbol("x")`, `symbols("x")` | A single symbol |
| `symbols("x y")`, `symbols("x,y")`, `symbols(["x", "y"])` | An array of symbols in input order |
| `Integer(n)`, `Rational(p, q)`, `Rational("3/7")` | A reduced exact number with `bigint` numerator `p` and positive denominator `q` |
| `fromScaledInteger(units, scale)` | An exact expression for the signed integer coefficient divided by 10 to the power of `scale` |
| `toScaledInteger(value, scale)` | The exact `bigint` coefficient for a rational expression or decimal literal |
| `toDecimalString(value, scale)` | Fixed-point decimal text with exactly `scale` fractional digits |
| `parse(text, options)`, `parseExpr`, `parse_expr` | A mathematical expression with optional local names and implicit multiplication |
| `sympify(value)` | Convert a string, number, bigint or expression into an `Expr` |
| `add`, `sub`, `mul`, `div`, `pow`, `neg`, `sqrt` | Arithmetic with exact coefficients and canonical sums and products |
| `pi`, `E`, `I`, `oo` | π, Euler's number, the imaginary unit and the positive infinity marker for limits |
| `Function("f")(x)`, `call("f", x)` | A symbolic function application |

Use strings or bigints for integers beyond JavaScript's safe range. Decimal and scientific notation are interpreted as exact decimals. For example, `parse("0.1 + 0.2")` gives `3/10`. A JavaScript calculation performed before calling the library preserves the precision of the supplied `number`.

Scales are integers from 0 through 100000. Supply coefficients as signed integer text, safe integers or bigints. For conversion back to a coefficient or decimal text, use a rational `Expr`, bigint, number or decimal literal such as `"1.25e2"`. Use `parse("1/8")` or `Rational(1, 8)` for fractions. Conversion checks exact divisibility and raises `RangeError` when a value needs rounding at the requested scale. See the [repayment example](GUIDE.md#reconcile-repayment-rows).

The grammar includes parentheses, function calls, unary signs, `+`, `-`, `*`, `/`, right-associative `**` or `^`, and factorial `!`. Powers bind more tightly than a leading minus sign. Names followed by parentheses represent functions. Locals bind a name to a specific symbol or expression. Enable implicit multiplication for forms such as `2x` and `3(x+1)`.

```ts
import { Symbol, parse } from "sympy-typescript";

const r = Symbol("r", { positive: true });
const area = parse("pi*r^2", { locals: { r } });
console.log(String(area.diff(r))); // 2*pi*r
console.log(String(r.pow(2).sqrt())); // r
```

The assumptions `real`, `positive` and `integer` distinguish symbols and inform selected root and absolute value rules. Use the same symbol object throughout a calculation. A real symbol `r` gives `sqrt(r**2) = Abs(r)`. A positive symbol gives `r`. General symbols retain the principal root.

## Inspect, transform and evaluate

- `expr.kind`, `expr.name` and `expr.args` expose the immutable expression tree. `freeSymbols` lists the distinct symbols. `has(target)` checks for a subtree.
- `expr.equals(other)` compares canonical structures. Use `simplify(a.sub(b)).isZero` to check identities that need further algebra. A zero result proves equality wherever both forms are defined.
- `expr.subs(x, value)` replaces a subtree. `expr.subs({x: 2, y: 3})` and `expr.subs(new Map([[x, y], [y, x]]))` apply simultaneous substitutions. Object keys address symbols by name.
- `String(expr)` and `sstr(expr)` give plain formulas. `latex(expr)` produces LaTeX. JSON serialization uses formula strings and arrays of strings for matrices. Keep assumption metadata alongside serialized formulas.
- `expr.evalf({x: 2})`, `evaluate` and `N` return real JavaScript numbers. `lambdify([x, y], expr)` prepares a reusable numeric function with positional arguments. It evaluates the expression tree through closures.

Elementary functions include `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `sinh`, `cosh`, `tanh`, `exp`, `log`, `ln`, `Abs`, `sign`, `floor`, `ceiling` and `factorial`. Angles use radians. Roots and selected special angles evaluate exactly. The imaginary unit supports symbolic arithmetic and complex quadratic solutions.

## Algebra

| Operation | Scope |
| --- | --- |
| `expand(e)` | Distribute products and positive integer powers |
| `factor(e, x?)` | Common factors, differences of squares, monic perfect squares, bounded rational-root extraction and even powers |
| `simplify(e)` | Compare compact candidates from elementary identities, rational cancellation, expansion and factoring |
| `trigsimp(e)` | Combine matching multiples of `sin(t)**2 + cos(t)**2` |
| `fraction(e)`, `together(e)` | Read numerator and denominator or combine a sum over a common denominator |
| `cancel(e, x?)` | Cancel rational polynomial factors with a monic GCD, plus exact symbolic division cases |
| `apart(e, x?)` | Partial fractions over rational linear factors, including repeated poles |
| `collect(e, x)`, `coeff(e, x, n)`, `degree(e, x)` | Group by powers, select a coefficient or return the polynomial degree |

`new Poly(e, x)` accepts symbolic coefficients independent of `x`. `allCoeffs()` orders them by descending degree. `nth(0)` is the constant coefficient and `LC()` is the leading coefficient. `div(other)` returns a quotient and remainder pair. `gcd(other)` uses rational coefficients. `diff()`, `eval(point)` and `asExpr()` convert between common polynomial operations. The zero polynomial has degree `-Infinity`.

Algebraic transformations preserve identities on the original domain. Keep the original denominator to track excluded points after cancellation. Factoring can retain a remaining polynomial when the bounded root search finishes.

## Calculus and equations

| Operation | Scope and return value |
| --- | --- |
| `diff(e, x, order = 1)` | Differentiate powers, products and elementary functions. Chain calls for mixed partials. |
| `integrate(e, x)` | Return one primitive for polynomials, affine powers, elementary functions, selected substitutions, rational partial fractions and polynomial products with sine, cosine or exponentials. |
| `integrate(e, [x, a, b])` | Evaluate a primitive at finite bounds. Checks include rational poles and affine tangent singularities. Choose an interval on a single continuous branch. |
| `limit(e, x, point, direction)` | Finite substitution, removable quotients, selected one-sided limits and rational functions at `oo` or `-oo`. Use `"+"` for the default right limit, `"-"` for the left, or `"±"` to compare both. |
| `series(e, x, point = 0, order = 6)` | Return the Taylor polynomial through degree `order - 1`, including selected removable quotients. |
| `summation(e, [x, a, b])` | Exact finite sum with inclusive integer bounds |
| `solve(e, x?)` | Distinct roots of linear, quadratic, biquadratic, factored and reducible polynomial equations, plus rational equations with denominator checks |
| `linsolve(equations, variables)` | An array of solution rows in variable order. Free variables remain symbolic. An empty array means the equations are inconsistent. |
| `nsolve(e, x, start, options?)` | A real Newton iteration with `tolerance` and `maxSteps`, defaulting to `1e-12` and `100` |

At finite real points, `limit` resolves `floor` and `ceiling` at integer boundaries and `sign` and `Abs` at zero. For example, `limit("floor(x)", "x", 0, "-")` returns `-1` and the right limit is `0`. Asking for both sides with `"±"` raises `RangeError` when they disagree. The calculation checks up to 32 derivatives for the first nonzero change and raises `UnsupportedOperationError` if the direction or rounding boundary remains ambiguous.

Pass equations as `Eq(lhs, rhs)`, an equality string or an expression equal to zero. A scalar identity has every value as a solution and raises `RangeError`. Symbolic coefficients use generic parameter values. Check special parameter choices separately when a leading coefficient or pivot can vanish.

## Linear algebra

`new Matrix(rows)` and `matrix(rows)` create immutable dense rectangular matrices. Index from zero with `get(i, j)`. `toArray()` returns a copy of the expression rows. Use `evalf({ x: 2 })` to obtain a fresh `number[][]` with a real value for each symbol. Use `eye(n)`, `zeros(m, n)`, `ones(m, n)` and `diag(...entries)` for standard matrices.

- `add`, `sub`, `mul`, `pow`, `T`, `trace`, `det`, `inv` and `charpoly` provide arithmetic, transpose, determinant, inverse and characteristic polynomial operations.
- `rref()` gives a reduced matrix and its pivot column indices. `rank()` counts pivots. `nullspace()` gives a basis of column vectors. `solve(rhs)` accepts a single column as an array or multiple right-hand sides as a matrix and returns the unique solution matrix.
- `dot`, `cross` and `norm` work on real vectors. `jacobian(expressions, variables)` and `hessian(expr, variables)` return matrices of derivatives.
- `map`, `subs` and `simplify` transform entries and return fresh matrices.

## Calculation limits

Use `UnsupportedOperationError` to catch symbolic operations outside the implemented rules. Input and domain checks use `SyntaxError`, `TypeError`, `ReferenceError` and `RangeError`. Explicit limits include 256 parser nesting levels, polynomial degree 4096, 100,000 term products per expansion, differentiation and series orders through 256, and 10,001 terms per finite sum. For large interactive workloads, run calculations in a worker and set time and memory budgets appropriate to your application.
