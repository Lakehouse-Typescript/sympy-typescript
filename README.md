# SymPy TypeScript — Symbolic algebra, calculus and matrices

Build exact expressions, differentiate functions and solve equations in TypeScript and JavaScript. This independent implementation follows [SymPy conventions](https://docs.sympy.org/latest/tutorials/intro-tutorial/index.html) and runs in Node.js or a browser.

Node.js 20+ · [Quick start](#quick-start) · [Features](https://github.com/Lakehouse-Typescript/sympy-typescript/blob/main/FEATURES.md) · [Algebra and calculus examples](GUIDE.md) · [Ecosystem](https://github.com/Lakehouse-Typescript/lakehouse-ecosystem-docs) · [Apache 2.0](LICENSE)

## Quick start

Run the [trajectory example](examples/trajectory.mjs) from the checkout.

```sh
npm ci
npm run demo
```

A ball starts 5 metres above the ground and travels upward at 20 metres per second. The derivative gives its velocity. Solve for zero velocity to find the peak, then solve for zero height to find the landing time.

```js
import { symbols, diff, solve, integrate } from "sympy-typescript";

const t = symbols("t");
const height = t.pow(2).mul(-5).add(t.mul(20), 5);
const velocity = diff(height, t);
const [peak] = solve(velocity, t);
const landing = solve(height, t).find(root => root.evalf() > 0);

console.log(String(velocity));             // -10*t + 20
console.log(String(peak));                 // 2
console.log(String(height.subs(t, peak))); // 25
console.log(String(integrate(velocity, [t, 0, peak]))); // 20
console.log(landing?.evalf().toFixed(3));  // 4.236
```

The ball reaches 25 metres after 2 seconds and lands after about 4.236 seconds.

Use `npm pack` to create a local archive. In a browser, import the built `dist/index.js` module directly or use a bundler.

[Solve a linear system](examples/linear-system.mjs) · [Symbolic matrices](GUIDE.md#evaluate-a-symbolic-matrix) · [Command line](GUIDE.md#command-line)
