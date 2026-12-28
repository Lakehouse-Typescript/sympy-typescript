import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Matrix,
  Symbol,
  matrix,
  eye,
  zeros,
  ones,
  diag,
  det,
  jacobian,
  hessian,
  latex,
} from "sympy-typescript";
test("immutable matrices support scalar and matrix arithmetic", () => {
  const rows = [
      [1, 2],
      [3, 4],
    ],
    m = matrix(rows);
  rows[0][0] = 7;
  assert.equal(String(m.get(0, 0)), "1");
  assert.deepEqual(m.shape, [2, 2]);
  assert.ok(
    m.T.equals(
      matrix([
        [1, 3],
        [2, 4],
      ]),
    ),
  );
  assert.ok(m.mul(2).sub(m).equals(m));
  assert.ok(m.add(zeros(2)).equals(m));
  assert.ok(ones(2, 3).mul(ones(3, 2)).equals(ones(2).mul(3)));
  assert.ok(m.trace().equals(5));
  assert.ok(m.pow(0).equals(eye(2)));
  assert.ok(m.pow(3).equals(m.mul(m).mul(m)));
  assert.ok(diag(1, 2, 3).det().equals(6));
  assert.equal(latex(m), "\\begin{bmatrix}1 & 2 \\\\ 3 & 4\\end{bmatrix}");
});
test("rectangular integer products preserve large values and cancellation", () => {
  const n = (1n << 80n) + 1n;
  const a = matrix([
    [n, 2, -n],
    [0, -1, n],
  ]);
  const b = matrix([
    [n, 1],
    [3, -2],
    [n, -1],
  ]);
  assert.ok(
    a.mul(b).equals(
      matrix([
        [6, 2n * n - 4n],
        [n * n - 3n, 2n - n],
      ]),
    ),
  );
});
test("matrix products preserve symbolic integers and fractions on either side", () => {
  const k = Symbol("k", { integer: true });
  for (const v of [k, "1/3"]) {
    const a = matrix([[v, 1]]);
    const b = matrix([[2], [3]]);
    const expected = a.get(0, 0).mul(2).add(3);
    assert.ok(a.mul(b).get(0, 0).equals(expected));
    assert.ok(b.T.mul(a.T).get(0, 0).equals(expected));
  }
});
test("evalf returns an independent numeric matrix in row order", () => {
  const a = matrix([["x", "1/2"], ["x**2", 3]]);
  const rows = a.evalf({ x: 2 });
  assert.deepEqual(rows, [[2, 0.5], [4, 3]]);
  rows[0][0] = 10;
  assert.deepEqual(a.T.evalf({ x: 3 }), [[3, 9], [0.5, 3]]);
  assert.throws(() => a.evalf(), /Missing value for x/);
  assert.deepEqual(eye(2).evalf(), [[1, 0], [0, 1]]);
});
test("fraction-free determinants and pivoted inverses preserve exact arithmetic", () => {
  for (const [rows, expected] of [
    [[[4]], "4"],
    [
      [
        [1, 2],
        [3, 4],
      ],
      "-2",
    ],
    [
      [
        [0, 1],
        [1, 1],
      ],
      "-1",
    ],
    [
      [
        [1, 2, 3],
        [0, 4, 5],
        [1, 0, 6],
      ],
      "22",
    ],
    [
      [
        ["x", 1],
        [1, "x"],
      ],
      "x**2-1",
    ],
    [
      [
        ["a", "b"],
        ["c", "d"],
      ],
      "a*d-b*c",
    ],
  ]) {
    const a = new Matrix(rows);
    assert.ok(det(a).equals(expected), String(det(a)));
    assert.ok(a.mul(a.inv()).simplify().equals(eye(a.rows)), String(a));
  }
  assert.ok(
    matrix([
      [2, 1],
      [1, 2],
    ])
      .charpoly("t")
      .asExpr()
      .equals("t**2-4*t+3"),
  );
});
test("row reduction returns pivots, nullspace and exact solutions", () => {
  const a = matrix([
      [1, 2, 3],
      [2, 4, 6],
    ]),
    [r, pivots] = a.rref();
  assert.deepEqual(pivots, [0]);
  assert.equal(a.rank(), 1);
  assert.ok(
    r.equals(
      matrix([
        [1, 2, 3],
        [0, 0, 0],
      ]),
    ),
  );
  assert.equal(a.nullspace().length, 2);
  for (const v of a.nullspace()) assert.ok(a.mul(v).equals(zeros(2, 1)));
  assert.deepEqual(
    matrix([
      [2, 1],
      [1, -1],
    ])
      .solve([7, 2])
      .toJSON(),
    [["3"], ["1"]],
  );
  assert.ok(
    matrix([
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      .solve([1, 2, 3])
      .equals(matrix([[1], [2]])),
  );
});
test("dimensions, singularity and inconsistent systems yield specific errors", () => {
  assert.throws(() => matrix([]), /rectangular/);
  assert.throws(() => matrix([[1], [2, 3]]), /rectangular/);
  assert.throws(() => eye(2).get(0, 2), /range/);
  assert.throws(() => ones(2, 3).inv(), /square/);
  assert.throws(() => eye(2).mul(eye(3)), /dimensions/);
  assert.throws(() => ones(2).inv(), /Singular/);
  assert.throws(() => ones(2).solve([1, 1]), /multiple/);
  assert.throws(() => ones(2).solve([1, 2]), /Inconsistent/);
});
test("vectors, Jacobians and Hessians share scalar arithmetic", () => {
  const a = matrix([[3, 4, 0]]),
    b = matrix([[0, 0, 1]]);
  assert.ok(a.norm().equals(5));
  assert.ok(a.dot(b).isZero);
  assert.ok(a.cross(b).equals(matrix([[4, -3, 0]])));
  assert.ok(
    jacobian(["x*y", "sin(x)"], ["x", "y"]).equals(
      matrix([
        ["y", "x"],
        ["cos(x)", 0],
      ]),
    ),
  );
  assert.ok(
    hessian("x**2+3*x*y+y**2", ["x", "y"]).equals(
      matrix([
        [2, 3],
        [3, 2],
      ]),
    ),
  );
});
test("characteristic polynomials over symbolic entries retain trace and determinant", () => {
  const a = matrix([
    ["a", "b", "c"],
    ["d", "e", "f"],
    ["g", "h", "i"],
  ]);
  const p = a.charpoly("z");
  assert.ok(p.nth(3).isOne);
  assert.ok(p.nth(2).equals(a.trace().neg()));
  assert.ok(p.nth(0).equals(a.det().neg()));
});
