import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
function run(args, input = "") {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    input,
  });
}
function success(args, input) {
  const result = run(args, input);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
test("CLI reads arguments and stdin", () => {
  assert.match(success(["--help"]), /Usage/);
  assert.equal(success(["expand", "-"], "(x+1)^2\n"), "x**2 + 2*x + 1");
  assert.equal(success(["diff", "sin(x^2)", "x"]), "2*x*cos(x**2)");
  assert.equal(success(["integrate", "x^2", "x", "0", "1"]), "1/3");
  assert.equal(success(["subs", "x^2+y", "x=2", "y=3"]), "7");
  assert.equal(success(["eval", "sin(x)", "x=pi/2"]), "1");
});
test("CLI returns parseable JSON and LaTeX", () => {
  assert.deepEqual(
    JSON.parse(success(["solve", "x**2 - 3*x = 4", "x", "--json"])),
    ["-1", "4"],
  );
  assert.equal(success(["det", '[["x",2],[1,"x"]]', "--latex"]), "x^{2} - 2");
  assert.deepEqual(JSON.parse(success(["inv", "[[1,2],[3,4]]", "--json"])), [
    ["-2", "1"],
    ["3/2", "-1/2"],
  ]);
  assert.equal(success(["latex", "sqrt(x)"]), "\\sqrt{x}");
});
test("CLI diagnoses missing arguments, invalid expressions and unsupported operations", () => {
  for (const args of [
    ["integrate", "x", "x", "2"],
    ["simplify", "x+"],
    ["foo", "x"],
    ["solve", "sin(x)", "x"],
    ["det", "[[1,2]]"],
  ]) {
    const result = run(args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^sympy-ts: /);
    assert.equal(result.stdout, "");
  }
});
