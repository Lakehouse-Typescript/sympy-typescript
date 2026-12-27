import { Matrix, symbols, linsolve, Eq } from "sympy-typescript";

// Both representations describe two purchases at the same unit prices.
const [tea, coffee] = symbols("tea coffee");
const equations = [
  Eq(tea.mul(2).add(coffee), 11),
  Eq(tea.add(coffee.mul(2)), 13),
];
const [[teaPrice, coffeePrice]] = linsolve(equations, [tea, coffee]);
console.log(
  "Tea costs " + String(teaPrice) + ", coffee costs " + String(coffeePrice),
);

const quantities = new Matrix([
  [2, 1],
  [1, 2],
]);
const prices = quantities.solve([11, 13]);
console.log("Unit price vector = " + String(prices));
console.log("Verified totals = " + String(quantities.mul(prices)));
