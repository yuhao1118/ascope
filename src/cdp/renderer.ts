import { readFileSync } from "node:fs";
import * as operations from "../advantagescope/operations.js";

export type Operation = keyof typeof operations;

const declarations = new Map<Operation, string>();

// Load only bundled entry points registered at build time. Reuse the function source while polling.
export function declaration(name: Operation) {
  if (!Object.hasOwn(operations, name)) throw new Error("Unknown renderer operation");
  let source = declarations.get(name);
  if (!source) {
    source = readFileSync(new URL("../renderer/" + name + ".txt", import.meta.url), "utf8");
    declarations.set(name, source);
  }
  return source;
}
