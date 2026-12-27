export interface Fraction {
  readonly p: bigint;
  readonly q: bigint;
}

export function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

export function lcm(a: bigint, b: bigint): bigint {
  return a === 0n || b === 0n ? 0n : (a / gcd(a, b)) * b;
}

export function reduce(p: bigint, q: bigint): Fraction {
  if (!q) throw new RangeError("Division by zero");
  const d = q < 0n ? -gcd(p, q) : gcd(p, q);
  return { p: p / d, q: q / d };
}

export type Scalar = bigint | number | string;

export function decimal(value: Scalar): Fraction {
  if (typeof value === "bigint") return { p: value, q: 1n };
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    !Number.isSafeInteger(value)
  )
    throw new RangeError(
      "Use a bigint or string for integers beyond the safe number range",
    );
  const match = /^([+-]?)(\d*\.?\d+|\d+\.)(?:[eE]([+-]?\d+))?$/.exec(
    String(value).trim(),
  );
  if (!match) throw new TypeError("Expected a finite decimal number");
  const [integer, frac = ""] = match[2].split(".");
  const exponent = Number(match[3] ?? 0) - frac.length;
  if (Math.abs(exponent) > 100000)
    throw new RangeError("Decimal exponent exceeds 100000");
  const p = BigInt(match[1] + integer + frac);
  return exponent >= 0
    ? { p: p * 10n ** BigInt(exponent), q: 1n }
    : reduce(p, 10n ** BigInt(-exponent));
}

export const plus = (a: Fraction, b: Fraction) =>
  reduce(a.p * b.q + a.q * b.p, a.q * b.q);
export const times = (a: Fraction, b: Fraction) => reduce(a.p * b.p, a.q * b.q);

/** Integer Newton iteration, rounded down. */
export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new RangeError("Expected a nonnegative integer");
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const next = (x + n / x) / 2n;
    if (next >= x) return x;
    x = next;
  }
}

// Pull out small square factors and recognize perfect squares of any size.
export function splitSquare(n: bigint): [bigint, bigint] {
  let root = isqrt(n);
  if (root * root === n) return [root, 1n];
  let scale = 1n;
  for (let k = 2n; k * k <= n && k <= 1000n; k += k === 2n ? 1n : 2n) {
    while (n % (k * k) === 0n) {
      scale *= k;
      n /= k * k;
    }
  }
  root = isqrt(n);
  return root * root === n ? [scale * root, 1n] : [scale, n];
}
