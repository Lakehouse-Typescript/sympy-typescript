#!/usr/bin/env node
import { readFileSync } from "node:fs";
import {
  type Expr,
  Matrix,
  parse,
  simplify,
  expand,
  factor,
  cancel,
  apart,
  together,
  diff,
  integrate,
  solve,
  nsolve,
  limit,
  series,
  summation,
  lambdify,
} from "./index.js";

const help = [
  "Usage: sympy-ts <command> <expression> [arguments] [--latex | --json]",
  "  simplify | expand | factor | cancel | apart | together | latex",
  "  diff       EXPR VARIABLE [ORDER]",
  "  integrate  EXPR VARIABLE [LOWER UPPER]",
  "  sum        EXPR VARIABLE LOWER UPPER",
  "  limit      EXPR VARIABLE POINT [+|-|±]",
  "  series     EXPR VARIABLE [POINT [ORDER]]",
  "  solve      EQUATION [VARIABLE]",
  "  nsolve     EQUATION VARIABLE START",
  "  subs       EXPR NAME=VALUE ...",
  "  eval       EXPR [NAME=VALUE ...]",
  "  det | inv | rref | rank  MATRIX",
  "",
  "  -h, --help  Show this help",
  "  --version   Print the installed version",
  "",
  "Use - as the expression to read standard input. Matrices are JSON row arrays.",
  "",
  "Examples:",
  "  sympy-ts diff 'sin(x**2)' x",
  "  sympy-ts solve 'x^2 - 3*x = 4' x --json",
  '  sympy-ts det \'[["x", 2], [1, "x"]]\' --latex',
].join("\n");

type Result = Expr | Expr[] | Matrix | number;
function main(args: string[]): void {
  if (!args.length || args.includes("--help") || args.includes("-h")) {
    console.log(help);
    return;
  }
  if (args.length === 1 && args[0] === "--version") {
    const pkg = new URL("../package.json", import.meta.url);
    console.log(JSON.parse(readFileSync(pkg, "utf8")).version);
    return;
  }
  const tex = args.includes("--latex"),
    json = args.includes("--json");
  if (tex && json) throw new Error("Choose one output format");
  const [command, source, ...rest] = args.filter(
    (a) => a !== "--latex" && a !== "--json",
  );
  if (command?.startsWith("-"))
    throw new Error(
      `Unknown option ${command.split("=")[0]}. Run sympy-ts --help`,
    );
  if (!source)
    throw new Error("Expected a command and expression. Run sympy-ts --help");
  const text = source === "-" ? readFileSync(0, "utf8").trim() : source;
  const [x, a, b] = rest;
  function arity(...counts: number[]) {
    if (!counts.includes(rest.length))
      throw new Error(
        "Unexpected arguments for " + command + ". Run sympy-ts --help",
      );
  }
  function run(): Result {
    switch (command) {
      case "simplify":
        arity(0);
        return simplify(text);
      case "expand":
        arity(0);
        return expand(text);
      case "factor":
        arity(0, 1);
        return factor(text, x);
      case "apart":
        arity(0, 1);
        return apart(text, x);
      case "cancel":
        arity(0, 1);
        return cancel(text, x);
      case "together":
        arity(0);
        return together(text);
      case "latex":
        arity(0);
        return parse(text);
      case "diff":
        arity(1, 2);
        return diff(text, x, a === undefined ? 1 : Number(a));
      case "integrate":
        arity(1, 3);
        return integrate(text, a === undefined ? x : [x, a, b]);
      case "sum":
        arity(3);
        return summation(text, [x, a, b]);
      case "limit":
        arity(2, 3);
        if (b !== undefined && b !== "+" && b !== "-" && b !== "±")
          throw new Error("Expected direction +, - or ±");
        return limit(text, x, a, b);
      case "series":
        arity(1, 2, 3);
        return series(text, x, a ?? 0, b === undefined ? 6 : Number(b));
      case "solve":
        arity(0, 1);
        return solve(text, x);
      case "nsolve":
        arity(2);
        return nsolve(text, x, Number(a));
      case "subs":
      case "eval": {
        const bindings = Object.fromEntries(
          rest.map((pair) => {
            const i = pair.indexOf("=");
            if (i <= 0) throw new Error("Expected NAME=VALUE");
            return [pair.slice(0, i), parse(pair.slice(i + 1))];
          }),
        );
        const e = parse(text).subs(bindings);
        return command === "eval" ? lambdify([], e)() : e;
      }
      case "det":
      case "inv":
      case "rank":
      case "rref": {
        arity(0);
        const m = new Matrix(JSON.parse(text));
        if (command === "det") return m.det();
        if (command === "inv") return m.inv();
        if (command === "rank") return m.rank();
        return m.rref()[0];
      }
      default:
        throw new Error("Unknown command " + command + ". Run sympy-ts --help");
    }
  }
  const result = run();
  function display(e: Expr | Matrix | number): string {
    if (typeof e === "number") return String(e);
    return tex || command === "latex" ? e.latex() : e.toString();
  }
  if (json)
    console.log(
      JSON.stringify(command === "latex" ? display(result as Expr) : result),
    );
  else if (Array.isArray(result))
    console.log("[" + result.map(display).join(", ") + "]");
  else console.log(display(result));
}
try {
  main(process.argv.slice(2));
} catch (e) {
  console.error("sympy-ts: " + (e instanceof Error ? e.message : String(e)));
  process.exitCode = 1;
}
