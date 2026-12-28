import {
  type Expr,
  type Variable,
  type Input,
  type Bindings,
  Integer,
  add,
  sub,
  mul,
  neg,
  div,
  pow,
  sympify,
  one,
  zero,
  variable,
  sqrt,
} from "./core.js";
import { simplify, cancel, expand } from "./algebra.js";
import { diff } from "./calculus.js";
import { Poly } from "./polynomial.js";

export type MatrixInput = readonly (readonly Input[])[];
function build(
  m: number,
  n: number,
  fn: (i: number, j: number) => Input,
): Matrix {
  if (!Number.isSafeInteger(m) || m < 1 || !Number.isSafeInteger(n) || n < 1)
    throw new RangeError("Matrix dimensions must be positive integers");
  return new Matrix(
    Array.from({ length: m }, (_, i) =>
      Array.from({ length: n }, (_, j) => fn(i, j)),
    ),
  );
}
function clean(a: Expr): Expr {
  return a.args.length ? cancel(expand(a)) : a;
}
function hasIntegerEntries(rows: readonly (readonly Expr[])[]): boolean {
  return rows.every((row) => row.every((v) => v.isNumber && v.isInteger));
}
function pivotRow(a: Expr[][], start: number, col: number): number {
  // Prefer a known nonzero rational to a generic symbolic pivot.
  let fallback = -1;
  for (let i = start; i < a.length; i++) {
    const v = a[i][col];
    if (v.isZero) continue;
    if (v.isNumber) return i;
    if (fallback < 0) fallback = i;
  }
  return fallback;
}

export class Matrix {
  readonly rows: number;
  readonly cols: number;
  private readonly data: readonly (readonly Expr[])[];
  constructor(rows: MatrixInput) {
    if (
      !Array.isArray(rows) ||
      !rows.length ||
      !Array.isArray(rows[0]) ||
      !rows[0].length ||
      rows.some((r) => !Array.isArray(r) || r.length !== rows[0].length)
    )
      throw new TypeError("Expected a nonempty rectangular matrix");
    this.rows = rows.length;
    this.cols = rows[0].length;
    this.data = Object.freeze(rows.map((r) => Object.freeze(r.map(sympify))));
    Object.freeze(this);
  }
  get shape(): readonly [number, number] {
    return [this.rows, this.cols];
  }
  get(i: number, j: number): Expr {
    if (
      !Number.isInteger(i) ||
      !Number.isInteger(j) ||
      i < 0 ||
      j < 0 ||
      i >= this.rows ||
      j >= this.cols
    )
      throw new RangeError("Matrix index out of range");
    return this.data[i][j];
  }
  toArray(): Expr[][] {
    return this.data.map((row) => [...row]);
  }
  /** Evaluate entries in row order for dense numerical routines. */
  evalf(bindings: Readonly<Record<string, number>> = {}): number[][] {
    return this.data.map((row) => row.map((value) => value.evalf(bindings)));
  }
  toJSON(): string[][] {
    return this.data.map((row) => row.map(String));
  }
  toString(): string {
    return (
      "Matrix([" +
      this.data.map((r) => "[" + r.join(", ") + "]").join(", ") +
      "])"
    );
  }
  latex(): string {
    return (
      "\\begin{bmatrix}" +
      this.data.map((r) => r.map((x) => x.latex()).join(" & ")).join(" \\\\ ") +
      "\\end{bmatrix}"
    );
  }
  map(fn: (value: Expr, i: number, j: number) => Input): Matrix {
    return build(this.rows, this.cols, (i, j) => fn(this.data[i][j], i, j));
  }
  subs(bindings: Bindings): Matrix {
    return this.map((v) => v.subs(bindings));
  }
  simplify(): Matrix {
    return this.map((v) => simplify(v));
  }
  equals(other: Matrix): boolean {
    return (
      this.rows === other.rows &&
      this.cols === other.cols &&
      this.data.every((r, i) => r.every((x, j) => x.equals(other.data[i][j])))
    );
  }
  get T(): Matrix {
    return build(this.cols, this.rows, (i, j) => this.data[j][i]);
  }
  transpose(): Matrix {
    return this.T;
  }
  private square(): void {
    if (this.rows !== this.cols)
      throw new RangeError("Expected a square matrix");
  }
  private withOther(b: Matrix, op: (a: Expr, b: Expr) => Expr): Matrix {
    if (this.rows !== b.rows || this.cols !== b.cols)
      throw new RangeError("Expected matrices with equal dimensions");
    return this.map((v, i, j) => op(v, b.data[i][j]));
  }
  add(b: Matrix): Matrix {
    return this.withOther(b, add);
  }
  sub(b: Matrix): Matrix {
    return this.withOther(b, sub);
  }
  mul(b: Matrix | Input): Matrix {
    if (!(b instanceof Matrix)) return this.map((v) => mul(v, b));
    if (this.cols !== b.rows)
      throw new RangeError("Incompatible matrix product dimensions");
    if (hasIntegerEntries(this.data) && hasIntegerEntries(b.data)) {
      // Accumulate exact products before constructing the result expression.
      return build(this.rows, b.cols, (i, j) => {
        const row = this.data[i];
        let sum = 0n;
        for (let k = 0; k < row.length; k++) sum += row[k].p * b.data[k][j].p;
        return sum === 0n ? zero : sum === 1n ? one : Integer(sum);
      });
    }
    return build(this.rows, b.cols, (i, j) =>
      add(...this.data[i].map((v, k) => mul(v, b.data[k][j]))),
    );
  }
  pow(n: number): Matrix {
    this.square();
    if (!Number.isSafeInteger(n))
      throw new RangeError("Expected an integer matrix power");
    let b: Matrix = n < 0 ? this.inv() : this,
      out = eye(this.rows);
    for (let k = Math.abs(n); k; k = Math.floor(k / 2)) {
      if (k % 2) out = out.mul(b);
      if (k > 1) b = b.mul(b);
    }
    return out;
  }
  trace(): Expr {
    this.square();
    return add(...this.data.map((r, i) => r[i]));
  }
  /** Fraction-free elimination with row pivoting. */
  det(): Expr {
    this.square();
    const a = this.toArray();
    let sign = one,
      last = one;
    for (let k = 0; k < this.rows - 1; k++) {
      const p = pivotRow(a, k, k);
      if (p < 0) return zero;
      if (p !== k) {
        [a[k], a[p]] = [a[p], a[k]];
        sign = neg(sign);
      }
      const pivot = a[k][k];
      for (let i = k + 1; i < this.rows; i++)
        for (let j = k + 1; j < this.cols; j++) {
          const num = sub(mul(pivot, a[i][j]), mul(a[i][k], a[k][j]));
          a[i][j] = clean(div(num, last));
        }
      last = pivot;
    }
    return clean(mul(sign, a[this.rows - 1][this.cols - 1]));
  }
  rref(): [Matrix, number[]] {
    const a = this.toArray().map((row) => row.map(clean)),
      pivots: number[] = [];
    for (let col = 0; col < this.cols && pivots.length < this.rows; col++) {
      const r = pivots.length,
        p = pivotRow(a, r, col);
      if (p < 0) continue;
      [a[r], a[p]] = [a[p], a[r]];
      const pivot = a[r][col];
      for (let j = col; j < this.cols; j++)
        a[r][j] = clean(div(a[r][j], pivot));
      for (let i = 0; i < this.rows; i++) {
        if (i === r || a[i][col].isZero) continue;
        const c = a[i][col];
        for (let j = col; j < this.cols; j++)
          a[i][j] = clean(sub(a[i][j], mul(c, a[r][j])));
      }
      pivots.push(col);
    }
    return [new Matrix(a), pivots];
  }
  rank(): number {
    return this.rref()[1].length;
  }
  nullspace(): Matrix[] {
    const [r, pivots] = this.rref();
    const basis: Matrix[] = [];
    for (let j = 0; j < this.cols; j++) {
      if (pivots.includes(j)) continue;
      const v = Array<Expr>(this.cols).fill(zero);
      v[j] = one;
      pivots.forEach((k, i) => (v[k] = neg(r.get(i, j))));
      basis.push(new Matrix(v.map((a) => [a])));
    }
    return basis;
  }
  solve(rhs: Matrix | readonly Input[]): Matrix {
    const b = rhs instanceof Matrix ? rhs : new Matrix(rhs.map((v) => [v]));
    if (this.rows !== b.rows)
      throw new RangeError("Expected matching row counts");
    const augmented = new Matrix(this.data.map((r, i) => [...r, ...b.data[i]]));
    const [r, pivots] = augmented.rref();
    if (pivots.some((k) => k >= this.cols))
      throw new RangeError("Inconsistent linear system");
    if (pivots.length < this.cols)
      throw new RangeError("Linear system has multiple solutions");
    return build(this.cols, b.cols, (i, j) => r.data[i][j + this.cols]);
  }
  inv(): Matrix {
    this.square();
    try {
      return this.solve(eye(this.rows));
    } catch (error) {
      if (
        error instanceof RangeError &&
        /Inconsistent|multiple solutions/.test(error.message)
      )
        throw new RangeError("Singular matrix");
      throw error;
    }
  }
  charpoly(gen: Variable = "lambda"): Poly {
    this.square();
    const x = variable(gen);
    if (this.data.some((row) => row.some((a) => a.has(x))))
      throw new TypeError("Choose a fresh polynomial variable");
    // The Faddeev–LeVerrier recurrence only divides by integers. Symbolic
    // entries stay polynomial even when a pivot would depend on the variable.
    const identity = eye(this.rows);
    let b = identity;
    const terms = [pow(x, this.rows)];
    for (let k = 1; k <= this.rows; k++) {
      const product = this.mul(b);
      const coefficient = expand(div(neg(product.trace()), k));
      terms.push(mul(coefficient, pow(x, this.rows - k)));
      if (k < this.rows)
        b = product.add(identity.mul(coefficient)).map((v) => expand(v));
    }
    return new Poly(add(...terms), x);
  }
  private vector(): Expr[] {
    if (this.rows !== 1 && this.cols !== 1)
      throw new RangeError("Expected a row or column vector");
    return this.data.flat();
  }
  dot(other: Matrix): Expr {
    const a = this.vector(),
      b = other.vector();
    if (a.length !== b.length)
      throw new RangeError("Expected vectors of equal length");
    return add(...a.map((v, i) => mul(v, b[i])));
  }
  norm(): Expr {
    return sqrt(this.dot(this));
  }
  cross(other: Matrix): Matrix {
    const a = this.vector(),
      b = other.vector();
    if (a.length !== 3 || b.length !== 3)
      throw new RangeError("Expected two three-dimensional vectors");
    const result = a.map((_, i) => {
      const j = (i + 1) % 3,
        k = (i + 2) % 3;
      return sub(mul(a[j], b[k]), mul(a[k], b[j]));
    });
    return new Matrix(this.rows === 1 ? [result] : result.map((v) => [v]));
  }
  jacobian(gens: readonly Variable[]): Matrix {
    return jacobian(this.vector(), gens);
  }
}
export const matrix = (rows: MatrixInput) => new Matrix(rows);
export const eye = (n: number) => build(n, n, (i, j) => (i === j ? one : zero));
export const zeros = (m: number, n = m) => build(m, n, () => zero);
export const ones = (m: number, n = m) => build(m, n, () => one);
export const diag = (...entries: Input[]) =>
  build(entries.length, entries.length, (i, j) =>
    i === j ? entries[i] : zero,
  );
export const det = (matrix: Matrix) => matrix.det();
export const jacobian = (values: readonly Input[], gens: readonly Variable[]) =>
  build(values.length, gens.length, (i, j) => diff(values[i], gens[j]));
export const hessian = (e: Input, gens: readonly Variable[]) =>
  jacobian(
    gens.map((x) => diff(e, x)),
    gens,
  );
