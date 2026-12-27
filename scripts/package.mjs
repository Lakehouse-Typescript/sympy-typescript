import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const dest = mkdtempSync(join(tmpdir(), "sympy-typescript-"));
const run = (cmd, args) =>
  execFileSync(cmd, args, {
    cwd: dest,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
try {
  const pack = execFileSync(
    "npm",
    ["pack", "--silent", "--pack-destination", dest],
    { encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .at(-1);
  writeFileSync(
    join(dest, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--offline",
    join(dest, pack),
  ]);
  const library = join(dest, "node_modules", "sympy-typescript");
  const manifest = JSON.parse(
    readFileSync(join(library, "package.json"), "utf8"),
  );
  assert.equal(Object.keys(manifest.dependencies ?? {}).length, 0);
  const file = readFileSync("test/types.ts", "utf8").replace(
    "../src/index.js",
    "sympy-typescript",
  );
  writeFileSync(join(dest, "consumer.ts"), file);
  writeFileSync(
    join(dest, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        noEmit: true,
        strict: true,
        target: "ES2022",
        module: "NodeNext",
        types: [],
        lib: ["ES2022"],
      },
      files: ["consumer.ts"],
    }),
  );
  run(resolve("node_modules/.bin/tsc"), ["-p", "tsconfig.json"]);
  const sample = (name) =>
    run(process.execPath, [join(library, "examples", name + ".mjs")]);
  assert.match(sample("trajectory"), /Peak at 2 s, 25 m high/);
  assert.match(sample("linear-system"), /Tea costs 3, coffee costs 5/);
  assert.equal(
    run(join(dest, "node_modules", ".bin", "sympy-ts"), [
      "integrate",
      "x^2",
      "x",
      "0",
      "1",
    ]),
    "1/3",
  );
  console.log(
    "Verified offline install, TypeScript declarations, both examples and the installed CLI for " +
      pack,
  );
} finally {
  rmSync(dest, { recursive: true, force: true });
}
