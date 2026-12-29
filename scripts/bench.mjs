import assert from "node:assert/strict";
import { cpus } from "node:os";
import { performance } from "node:perf_hooks";
import {
  lambdify,
  matrix,
  parse,
  Rational,
  toScaledInteger,
} from "sympy-typescript";

function measure(name, run, check) {
  const times = [];
  for (let i = 0; i < 12; i++) {
    const start = performance.now();
    const result = run();
    const elapsed = performance.now() - start;
    check(result);
    if (i >= 3) times.push(elapsed);
  }
  times.sort((a, b) => a - b);
  console.log(name.padEnd(36), times[4].toFixed(3).padStart(9), "ms");
}

const expr = parse("sin(x*y) + 3*x**2 - y/4 + exp(x/2)");
const points = Array.from({ length: 10000 }, (_, i) => ({
  x: i / 10000,
  y: 0.75,
}));
const f = lambdify(["x", "y"], expr);
const expected = points.reduce((sum, { x, y }) => sum + f(x, y), 0);
const rows = Array.from({ length: 24 }, (_, i) =>
  Array.from({ length: 24 }, (_, j) => ((i + 2 * j) % 11) - 4),
);
const a = matrix(rows);
const square = matrix(
  rows.map((row) =>
    row.map((_, j) => row.reduce((sum, v, k) => sum + v * rows[k][j], 0)),
  ),
);

console.log(
  process.version,
  cpus()[0]?.model,
  "— median of 9 runs after 3 warmups",
);
measure(
  "evalf at 10,000 points",
  () => points.reduce((sum, point) => sum + expr.evalf(point), 0),
  (result) => assert.equal(result, expected),
);
measure(
  "evaluate a 24 × 24 integer matrix",
  () => a.evalf(),
  (result) => assert.deepEqual(result, rows),
);
measure(
  "multiply 24 × 24 integer matrices",
  () => a.mul(a),
  (result) => assert.ok(result.equals(square)),
);

const amounts = Array.from(
  { length: 10000 },
  (_, i) =>
    String(9007199254740993n + BigInt(i)) +
    "." +
    String(i % 100).padStart(2, "0"),
);
const units = amounts.map((amount) => BigInt(amount.replace(".", "")));
measure(
  "10,000 decimals via rationals",
  () => amounts.map((amount) => toScaledInteger(Rational(amount), 2)),
  (result) => assert.deepEqual(result, units),
);
measure(
  "10,000 decimals directly to units",
  () => amounts.map((amount) => toScaledInteger(amount, 2)),
  (result) => assert.deepEqual(result, units),
);
