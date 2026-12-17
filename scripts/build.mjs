// Package each permitted renderer entry with its imports. CDP receives only
// one function per request, with no dependency on Node or an ESM loader.
import { build } from "esbuild";
import { chmodSync } from "node:fs";
import * as operations from "../dist/advantagescope/operations.js";

for (const name of Object.keys(operations)) {
  await build({
    stdin: {
      contents: `export { ${name} } from "./dist/advantagescope/operations.js"`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "browser",
    target: "es2023",
    format: "iife",
    globalName: "entry",
    banner: { js: "function(...args) {" },
    footer: { js: `return entry.${name}(...args); }` },
    outfile: `dist/renderer/${name}.txt`,
  });
}

chmodSync("dist/cli.js", 0o755);
