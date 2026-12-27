import {
  type Input,
  type Expr,
  compare,
  factors,
  coefficient,
  sympify,
  neg,
  pow,
  half,
  pi,
  oo,
  I,
  E,
} from "./core.js";

function monomial(e: Expr): Map<string, number> {
  const powers = new Map<string, number>();
  for (const f of factors(e)) {
    if (f.isSymbol) powers.set(f.name, 1);
    if (f.kind === "pow" && f.args[0].isSymbol && f.args[1].isNumber)
      powers.set(f.args[0].name, Number(f.args[1].p) / Number(f.args[1].q));
  }
  return powers;
}

function orderedTerms(e: Expr): Expr[] {
  const names = e.freeSymbols.map((s) => s.name);
  const terms = e.args.map((term) => ({
    term,
    powers: monomial(term),
    base: coefficient(term)[1],
  }));
  terms.sort((a, b) => {
    for (const name of names) {
      const d = (b.powers.get(name) ?? 0) - (a.powers.get(name) ?? 0);
      if (d) return d;
    }
    return (
      Number(a.term.isNumber) - Number(b.term.isNumber) ||
      compare(a.base, b.base)
    );
  });
  return terms.map((t) => t.term);
}
function orderFactors(a: Expr, b: Expr): number {
  if (a.isNumber || b.isNumber) return Number(b.isNumber) - Number(a.isNumber);
  const x = a.kind === "pow" ? a.args[0] : a,
    y = b.kind === "pow" ? b.args[0] : b;
  const rank = (e: Expr) =>
    e.isNumber
      ? 0
      : e.kind === "constant"
        ? 1
        : e.isSymbol
          ? 2
          : e.kind === "add"
            ? 3
            : 4;
  return rank(x) - rank(y) || compare(x, y) || compare(a, b);
}

const greek = new Set(
  "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega".split(
    " ",
  ),
);
function texName(name: string): string {
  const [head, ...tail] = name.split("_");
  const base = greek.has(head) ? "\\" + head : head;
  return tail.length ? base + "_{" + tail.join("\\_") + "}" : base;
}

export function render(e: Expr, tex: boolean): string {
  const wrap = (text: string) =>
    tex ? "\\left(" + text + "\\right)" : "(" + text + ")";
  const fraction = (top: string, bottom: string) =>
    tex ? "\\frac{" + top + "}{" + bottom + "}" : top + "/" + bottom;
  function write(x: Expr, parent = 0): string {
    if (x.isNumber) {
      const text =
        x.q === 1n
          ? x.name
          : (x.p < 0n ? "-" : "") +
            fraction(String(x.p < 0n ? -x.p : x.p), String(x.q));
      return parent > 2 && (x.p < 0n || x.q !== 1n) ? wrap(text) : text;
    }
    if (x.isSymbol) return tex ? texName(x.name) : x.name;
    if (x.kind === "constant")
      return tex
        ? x === pi
          ? "\\pi"
          : x === oo
            ? "\\infty"
            : x === I
              ? "i"
              : x === E
                ? "e"
                : x.name
        : x.name;
    if (x.kind === "add") {
      const text = orderedTerms(x)
        .map((term, i) => {
          const s = write(term);
          return i === 0
            ? s
            : s.startsWith("-")
              ? " - " + s.slice(1)
              : " + " + s;
        })
        .join("");
      return parent > 1 ? wrap(text) : text;
    }
    if (
      x.kind === "mul" ||
      (x.kind === "pow" && x.args[1].isNumber && x.args[1].p < 0n)
    ) {
      const top: string[] = [],
        bottom: string[] = [];
      let sign = "";
      for (const f of [...factors(x)].sort(orderFactors)) {
        if (f.isNumber) {
          if (f.p < 0n) sign = "-";
          const n = f.p < 0n ? -f.p : f.p;
          if (n !== 1n) top.push(String(n));
          if (f.q !== 1n) bottom.push(String(f.q));
        } else if (f.kind === "pow" && f.args[1].isNumber && f.args[1].p < 0n) {
          bottom.push(write(pow(f.args[0], neg(f.args[1])), tex ? 0 : 2));
        } else top.push(write(f, 2));
      }
      const sep = tex ? " " : "*";
      if (
        !tex &&
        sign &&
        x.args.length === 2 &&
        x.args[1].kind === "add" &&
        x.args[0].equals(-1)
      )
        top.unshift("1");
      const t = top.join(sep) || "1",
        b = bottom.join(sep);
      const text =
        sign + (b ? fraction(t, !tex && bottom.length > 1 ? wrap(b) : b) : t);
      return parent > 2 ? wrap(text) : text;
    }
    if (x.kind === "pow") {
      const [a, b] = x.args;
      if (b.equals(half))
        return tex ? "\\sqrt{" + write(a) + "}" : "sqrt(" + write(a) + ")";
      const text =
        write(a, 4) + (tex ? "^{" + write(b) + "}" : "**" + write(b, 3));
      return parent > 3 ? wrap(text) : text;
    }
    const args = x.args.map((a) => write(a)).join(", ");
    if (!tex) return x.name + "(" + args + ")";
    if (x.name === "Abs") return "\\left|" + args + "\\right|";
    if (x.name === "exp") return "e^{" + args + "}";
    if (x.name === "factorial") return write(x.args[0], 4) + "!";
    const name = /^(sin|cos|tan|sinh|cosh|tanh|log)$/.test(x.name)
      ? "\\" + x.name
      : x.name.length === 1
        ? x.name
        : "\\operatorname{" + x.name.replaceAll("_", "\\_") + "}";
    return name + wrap(args);
  }
  return write(e);
}

export function latex(input: Input | { latex(): string }): string {
  return typeof input === "object" ? input.latex() : sympify(input).latex();
}
export function sstr(input: Input): string {
  return sympify(input).toString();
}
