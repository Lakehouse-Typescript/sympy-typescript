# SymPy TypeScript - Solve equations and compute symbolic derivatives

Differentiate a formula, solve an equation or work with symbolic matrices in Node.js or a browser. This independent TypeScript library follows [SymPy conventions](https://docs.sympy.org/latest/tutorials/intro-tutorial/index.html) and supports exact arithmetic.

Node.js 20+ · [Quick start](#quick-start) · [Install from source](#install-from-source) · [CLI](#command-line) · [Features](https://github.com/Lakehouse-Typescript/sympy-typescript/blob/main/FEATURES.md) · [Algebra and calculus examples](GUIDE.md) · [Ecosystem](https://github.com/Lakehouse-Typescript/lakehouse-ecosystem-docs) · [Apache 2.0](LICENSE)

## Quick start

How high does a ball go if it starts 5 metres above the ground and travels upward at 20 metres per second? Run the [trajectory example](examples/trajectory.mjs) from the repository root.

```sh
npm ci
npm run demo
```

The ball peaks at 25 metres after 2 seconds and lands about 4.236 seconds after launch.

## Find the peak and landing time

Save this as `flight.mjs` in the repository root and run `node flight.mjs`. The derivative of height gives velocity. At the peak, velocity is zero. At landing, height is zero.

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

The integral gives the change in height, 20 metres. Add the starting height of 5 metres to get the peak of 25 metres. The positive root of the height equation gives the landing time.

Use `npm pack` to create a local archive. In a browser, import the built `dist/index.js` module directly or use a bundler.

## Command line

After `npm run build`, use `node dist/cli.js --help` for options or `node dist/cli.js --version` to check the version. The installed command is `sympy-ts`.

Run `node dist/cli.js diff '5 + 20*x - 5*x**2' x` to get the velocity from the trajectory. At `x = 2` it reaches zero, which is when the ball peaks.

[Solve a linear system](examples/linear-system.mjs) · [Symbolic matrices](GUIDE.md#evaluate-a-symbolic-matrix) · [Command line](GUIDE.md#command-line)

## Install from source

### Run the local CLI

After `npm install` and `npm run build` in the repository root, use these commands to see the options and version for `sympy-ts`.

```sh
npm run --silent cli -- --help
npm run --silent cli -- --version
```

### Test the npm archive

Pack the checkout and install the archive in a temporary project. The final command prints the version of `sympy-ts` from that project.

```sh
npm install
app=$(mktemp -d)
npm pack --silent --pack-destination "$app"
npm --prefix "$app" install "$app"/*.tgz
"$app/node_modules/.bin/sympy-ts" --version
```
