#!/usr/bin/env node
import { parse } from "./core/arguments.js";
import { emit, failure } from "./core/result.js";
import { run } from "./commands/run.js";

const argv = process.argv.slice(2);
let command = "parse";
const json = argv.includes("--json");

try {
  const args = parse(argv);
  command = args.command;
  const result = await run(args);
  emit(json, command, result);
} catch (error) {
  emit(json, command, null, failure(error));
}
