import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../dist/core/arguments.js";

test("reject ambiguous or unbounded commands", () => {
  for (const text of [
    "app stop --port 1234",
    "time seek NaN",
    "data get k --at Infinity",
    "skill install --user --project .",
    "skill install --project .",
    "update --enable --disable",
    "update --check --enable",
    "update --port 8001",
    "update --session foo",
    "view bind k --as component",
    "data list --limit 501",
    "app start --session ../x",
    "data series k --from 2",
    "app status --port 99 --session x",
    "time play --speed 0",
    "snapshot --json --json",
    "source open",
    "tab add wat",
  ])
    assert.throws(() => parse(text.split(" ")), { code: "USAGE" });
});

test("group help, raw values and global options", () => {
  assert.match(parse(["time", "--help"]).help, /time seek/);
  assert.deepEqual(parse(["--json", "data", "get", 'a "b"\n']).words, ['a "b"\n']);
});
