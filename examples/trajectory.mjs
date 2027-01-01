// Run `npm run demo` from the repository root.

import {
  symbols,
  Rational,
  solve,
  diff,
  integrate,
  lambdify,
} from "sympy-typescript";

// A ball starts 5 m above the ground with an upward velocity of 20 m/s.
const t = symbols("t");
const height = Rational(-5).mul(t.pow(2)).add(t.mul(20), 5);
const velocity = diff(height, t);
const [peak] = solve(velocity, t);
const landing = solve(height, t).find((root) => root.evalf() >= 0);
const rise = integrate(velocity, [t, 0, peak]);
const sample = lambdify(t, height);

console.log("Height (m) = " + String(height));
console.log("Velocity (m/s) = " + String(velocity));
console.log(
  "Peak at " + String(peak) + " s, " + String(height.subs(t, peak)) + " m high",
);
console.log("Rise to peak = " + String(rise) + " m");
console.log(
  "Landing at " + String(landing) + " s (" + landing.evalf().toFixed(3) + " s)",
);
console.log(
  "Height each second (m) = " +
    [0, 1, 2, 3, 4].map((t) => sample(t)).join(", "),
);
