import { execFileSync } from "node:child_process";
import path from "node:path";
import assert from "node:assert/strict";

// Resolve native paths before overriding HOME, especially under Git Bash on Windows.
const home = path.resolve(process.argv[2]);
const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: home, XDG_STATE_HOME: home };
const run = (...args) => execFileSync(process.execPath, args, { env, encoding: "utf8" });
assert.equal(run("-p", "require('node:os').homedir()").trim(), home);
const cli = path.join(home, "node_modules/ascope/dist/cli.js");
const result = JSON.parse(run(cli, "skill", "install", "--json"));
assert.equal(result.data.path, path.join(home, ".agents/skills/ascope"));
assert.equal(result.data.installed, true);
