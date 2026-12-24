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
    "data series k --from 2 --to 3 --sampling fixed",
    "view read --from 10",
    "view read --to 15",
    "view read --from 20 --to 10",
    "view read --from 10 --to Infinity",
    "view read --from 10 --to 12 --at 11",
    "view read --from 10 --to 12 --match text",
    "view read --from 10 --to 12 --source real",
    "view export out.txt --from 10 --to 12",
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
  assert.match(parse(["data", "get", "--help"]).help, /last changed value/);
  assert.match(parse(["data", "series", "--help"]).help, /valueChangedSec/);
  assert.deepEqual(parse(["--json", "data", "get", 'a "b"\n']).words, ['a "b"\n']);
});

test("view read accepts an inclusive interval, including a single timestamp", () => {
  const { opts } = parse("view read --tab t --absolute --from 10 --to 10 --limit 1".split(" "));
  assert.equal(opts.from, "10");
  assert.equal(opts.to, "10");
  assert.equal(opts.absolute, true);
  assert.match(parse(["view", "read", "--help"]).help, /--from.*--to/);
});
