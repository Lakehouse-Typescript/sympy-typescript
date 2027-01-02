export type Kind =
  "number" | "constant" | "symbol" | "add" | "mul" | "pow" | "function";

export interface Assumptions {
  real?: boolean;
  positive?: boolean;
  integer?: boolean;
}

export const identifier = /^[\p{L}_][\p{L}\p{N}_]*$/u;
