import { Expr, type Input, Rational } from "./core.js";
import { decimalParts, powerOfTen, type Scalar } from "./rational.js";

function checkScale(scale: number): void {
  if (!Number.isInteger(scale) || scale < 0 || scale > 100000)
    throw new RangeError("Expected an integer scale from 0 to 100000");
}

/** Convert a signed integer coefficient and decimal scale to an exact rational. */
export function fromScaledInteger(value: Scalar, scale: number): Expr {
  checkScale(scale);
  if (typeof value === "string") {
    value = value.trim();
    if (!/^[+-]?\d+$/.test(value))
      throw new TypeError("Expected signed integer text");
  } else if (typeof value === "number") {
    if (!Number.isSafeInteger(value))
      throw new RangeError("Expected a safe integer, bigint or integer text");
  } else if (typeof value !== "bigint") {
    throw new TypeError("Expected an integer coefficient");
  }
  return Rational(BigInt(value), powerOfTen(scale));
}

function inexact(scale: number): never {
  throw new RangeError("Value cannot be represented exactly at scale " + scale);
}

/** Get the exact integer coefficient. String inputs are decimal literals. */
export function toScaledInteger(value: Input, scale: number): bigint {
  checkScale(scale);
  if (value instanceof Expr) {
    // Rational nodes are reduced, so their denominator must divide 10^scale.
    const q = value.q;
    const factor = powerOfTen(scale);
    if (factor % q) inexact(scale);
    return value.p * (factor / q);
  }
  const { p, exponent } = decimalParts(value);
  const shift = exponent + scale;
  if (shift === 0 || p === 0n) return p;
  if (shift > 0) return p * powerOfTen(shift);
  const divisor = powerOfTen(-shift);
  if (p % divisor) inexact(scale);
  return p / divisor;
}

/** Format a rational or decimal literal with exactly `scale` fractional digits. */
export function toDecimalString(value: Input, scale: number): string {
  const units = toScaledInteger(value, scale);
  if (scale === 0) return String(units);
  const digits = String(units < 0n ? -units : units).padStart(scale + 1, "0");
  return (
    (units < 0n ? "-" : "") +
    digits.slice(0, -scale) +
    "." +
    digits.slice(-scale)
  );
}
