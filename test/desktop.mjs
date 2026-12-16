import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const log = process.env.ASCOPE_LOG;
const exe = process.env.ASCOPE_BIN ?? path.resolve("dist/cli.js");
const home = fs.mkdtempSync(path.join(os.tmpdir(), "ascope-test-"));
const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: home, XDG_STATE_HOME: home };
function call(...args) {
  const p = spawnSync(process.execPath, [exe, "--json", ...args], { env, encoding: "utf8", timeout: 25000 });
  assert.equal(p.stderr, "", p.stderr || String(p.error));
  const result = JSON.parse(p.stdout);
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.ok, p.status === 0);
  return result;
}
function ok(...args) {
  const result = call(...args);
  assert.ok(result.ok, JSON.stringify([args, result.error]));
  return result.data;
}
function fails(code, ...args) {
  const result = call(...args);
  assert.equal(result.error?.code, code, JSON.stringify(result));
}
test("fresh managed desktop, log values, time, tabs, field and layout", async (t) => {
  assert.ok(
    log && process.env.ASCOPE_APP,
    "Set ASCOPE_APP and ASCOPE_LOG to the app and recorded test fixture",
  );
  const app = ok("app", "start");
  t.after(() => {
    assert.equal(ok("app", "stop").running, false);
    assert.equal(ok("app", "status").running, false);
  });
  assert.ok(app.diagnostics[0].compatible);
  assert.ok(ok("app", "start").reused);
  const port = String(app.port);
  assert.equal(ok("window", "list", "--port", port).windows.length, 1);
  fails("USAGE", "app", "stop", "--port", port);
  fails("WINDOW", "snapshot", "--window", "stale");
  assert.equal(ok("snapshot", "--window", app.windows[0].id).window, app.windows[0].id);
  const copy = path.join(home, process.platform === "win32" ? "中文 test.wpilog" : '中文 "test".wpilog');
  fs.copyFileSync(log, copy);
  assert.equal(ok("source", "open", copy).fields, 452);
  ok("time", "seek", "10");
  assert.equal(ok("source", "open", log).state, "indexed");
  const before = ok("snapshot");
  assert.equal(before.time.mode, "idle");
  const key = "/RealOutputs/Auto/Result",
    pose = "/RealOutputs/Localization/FusedPose";
  fails("DATA_NOT_READY", "data", "get", key, "--port", port);
  fails("NO_SAMPLE", "data", "get", key, "--at", "2");
  assert.deepEqual(ok("tab", "list"), before.tabs);
  assert.equal(ok("data", "get", key, "--at", "30").value, "SUCCESS");
  assert.equal(ok("data", "get", key, "--at", "70").value, "CANCELLED");
  assert.equal(ok("data", "get", key, "--at", "2208250", "--absolute").value, "SUCCESS");
  for (const [from, to, n] of [
    [0, 90, 2],
    [0, 10, 0],
    [30, 40, 0],
  ]) {
    const result = ok("data", "series", key, "--from", from, "--to", to);
    assert.equal(result.total, n);
    if (n)
      assert.deepEqual(
        result.items.map((x) => x.sampleSec),
        [2208246.019627, 2208281.974441],
      );
  }
  fails("NO_KEY", "data", "get", "not-a-key");
  fails("OUT_OF_RANGE", "time", "seek", "1000");
  fails("NOT_LIVE", "time", "follow");
  assert.equal(ok("time", "seek", "30").relativeSec, 30);
  assert.equal(ok("time", "play", "--speed", "2").mode, "playback");
  await wait(150);
  const paused = ok("time", "pause");
  assert.ok(paused.relativeSec > 30.25);
  assert.equal(ok("time", "status").selectedSec, paused.selectedSec);
  const range = ok("time", "range", "10", "40");
  assert.ok(Math.abs(range.visible[1] - range.visible[0] - 30) < 1e-5);
  fails("PROTECTED", "tab", "close", before.tabs[0].id);
  const table = ok("tab", "add", "table", "--title", "Test");
  ok("view", "bind", key, "--as", "column");
  ok("tab", "rename", table.id, "Items");
  const graph = ok("tab", "add", "graph", "--title", "Items");
  ok("view", "bind", key, "--as", "discrete");
  fails("TYPE", "view", "bind", key, "--as", "left");
  ok("tab", "select", table.id);
  ok("tab", "close", table.id);
  fails("STALE_REF", "tab", "select", table.id);
  ok("tab", "add", "field2d");
  ok("view", "bind", pose, "--as", "robot");
  const tab = ok("tab", "add", "field3d", "--title", "Auto review");
  ok("view", "field", "--game", "FRC:Axes");
  fails("ASSET", "view", "bind", pose, "--as", "robot", "--model", "missing");
  const args = ["view", "bind", pose, "--as", "robot", "--model", "KitBot"];
  const robot = ok(...args);
  assert.ok(ok(...args).unchanged);
  const hidden = ok("view", "hide", robot.binding);
  assert.equal(hidden.bindings[0].visible, false);
  fails("STALE_REF", "view", "remove", robot.binding);
  const shown = ok("view", "show-item", hidden.bindings[0].id);
  const child = ok("view", "bind", pose, "--as", "vision", "--parent", shown.bindings[0].id);
  fails("HAS_CHILDREN", "view", "remove", child.bindings[0].id);
  ok("view", "remove", child.binding);
  const x = pose + "/translation/x";
  assert.equal(typeof ok("data", "get", x).value, "number");
  ok("view", "bind", x, "--as", "left", "--tab", graph.id);
  ok("view", "bind", x, "--as", "right", "--tab", graph.id);
  const file = path.join(home, "test.json");
  ok("layout", "save", file);
  fails("FILE_ERROR", "layout", "save", file);
  ok("tab", "select", graph.id);
  assert.equal(ok("layout", "load", file).selected, tab.id);
  assert.equal(ok("view", "show").bindings[0].options.model, "KitBot");
  const invalid = JSON.parse(fs.readFileSync(file));
  invalid.version = "4.1.0";
  fs.writeFileSync(file, JSON.stringify(invalid));
  fails("INVALID_LAYOUT", "layout", "load", file);
  assert.equal(ok("snapshot").view.tab, tab.id);
  const png = path.join(home, "test.png");
  assert.ok(ok("screenshot", png).width > 0);
  fails("FILE_ERROR", "screenshot", png);
  assert.ok(ok("screenshot", png, "--overwrite").height > 0);
  console.log("Desktop artifacts:", home);
});
