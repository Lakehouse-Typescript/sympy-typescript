import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Rational,
  parse,
  fromScaledInteger,
  toScaledInteger,
  toDecimalString,
} from "sympy-typescript";

test("repayment totals move between minor units, expressions and NUMERIC text", () => {
  const principal = fromScaledInteger(30000n, 2);
  const interest = principal.mul(Rational("0.12"), Rational(3, 12));
  assert.equal(toScaledInteger(interest, 2), 900n);
  assert.equal(toDecimalString(principal.add(interest), 2), "309.00");
  assert.equal(toDecimalString(principal.add(interest).div(3), 2), "103.00");
  assert.equal(toScaledInteger("103.00", 2), 10300n);
});

test("scaled numbers preserve wide coefficients, signs, precision and padding", () => {
  for (const [coefficient, scale, text] of [
    [0, 0, "0"],
    [-0, 2, "0.00"],
    [-1, 3, "-0.001"],
    [" +00000120 ", 2, "1.20"],
    ["-9007199254740993", 0, "-9007199254740993"],
    [900719925474099301n, 2, "9007199254740993.01"],
    [
      12345678901234567890123456789012345678n,
      18,
      "12345678901234567890.123456789012345678",
    ],
    [1n, 25, "0." + "0".repeat(24) + "1"],
  ]) {
    const amount = fromScaledInteger(coefficient, scale);
    assert.ok(amount.equals(Rational(text)));
    assert.equal(toScaledInteger(amount, scale), BigInt(coefficient));
    assert.equal(toScaledInteger(text, scale), BigInt(coefficient));
    assert.equal(toDecimalString(amount, scale), text);
  }
});

test("decimal literals are rescaled directly with an exact remainder check", () => {
  for (const [literal, scale, expected] of [
    ["-0.000000e20", 0, 0n],
    ["+1.", 2, 100n],
    [" .50 ", 1, 5n],
    ["-.2e+2", 3, -20000n],
    ["-10300E-2", 2, -10300n],
    ["0.001200", 4, 12n],
    ["0.0000000000000000000000001e25", 0, 1n],
    [1.25, 2, 125n],
    [123n, 2, 12300n],
    [1e-7, 10, 1000n],
  ]) {
    assert.equal(toScaledInteger(literal, scale), expected);
    assert.equal(toScaledInteger(Rational(literal), scale), expected);
  }
  assert.equal(toDecimalString(parse("1/8"), 3), "0.125");
  for (const value of [
    Rational(-1, 3),
    Rational(1, 8),
    "-0.001",
    "1E-3",
    0.1 + 0.2,
  ]) {
    assert.throws(() => toScaledInteger(value, 2), /exactly/);
    assert.throws(() => toDecimalString(value, 2), /exactly/);
  }
});

test("scaled conversions validate coefficients, literal syntax, scales and expression kinds", () => {
  for (const scale of [-1, 0.5, NaN, Infinity, 100001, "2", null]) {
    assert.throws(() => fromScaledInteger(1n, scale), RangeError);
    assert.throws(() => toScaledInteger(0n, scale), RangeError);
    assert.throws(() => toDecimalString(0, scale), RangeError);
  }
  for (const value of ["", "+", "0x10", "1.0", "1e2", 2.1, true, [1], null]) {
    assert.throws(() => fromScaledInteger(value, 2));
  }
  for (const value of [
    "",
    ".",
    "1.2.3",
    "1/2",
    "1+2",
    "1e",
    "1_0",
    NaN,
    Infinity,
    true,
    [1],
    null,
  ]) {
    assert.throws(() => toScaledInteger(value, 2), TypeError);
  }
  assert.throws(() => toScaledInteger(parse("x+2"), 2), TypeError);
  assert.throws(() => toScaledInteger("1e100001", 2), RangeError);
  assert.throws(() => toScaledInteger(2 ** 53, 2), RangeError);
  assert.throws(() => fromScaledInteger(2 ** 53, 2), RangeError);
  assert.equal(toScaledInteger("1e-100000", 100000), 1n);
});
