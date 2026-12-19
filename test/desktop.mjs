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
  const p = spawnSync(process.execPath, [exe, "--json", ...args], { env, encoding: "utf8", timeout: 75000 });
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

function checkEventReview({ table, graph, console: messages }, result) {
  const volts = "/Drive/State/BatteryVolts";
  const enabled = "/DriverStation/Enabled";
  const event = ok("data", "series", result, "--from", "60", "--to", "65").items[0];
  assert.equal(event.value, "CANCELLED");
  const instant = String(event.sampleSec);
  const range = ["--from", "62", "--to", "62.1"];
  const read = (id, ...args) => ok("view", "read", "--tab", id, ...args);

  for (const key of [enabled, result, volts]) ok("view", "bind", key, "--as", "column", "--tab", table);
  ok("view", "bind", volts, "--as", "left", "--tab", graph);
  ok("view", "bind", result, "--as", "discrete", "--tab", graph);
  ok("time", "seek", instant, "--absolute");
  ok("time", "range", "20", "30");
  const before = ok("snapshot");

  const rows = read(table, ...range);
  const changes = ok("data", "series", volts, ...range);
  assert.equal(rows.total, 5);
  assert.deepEqual(
    rows.items.map((row) => row.time),
    changes.items.map((item) => item.sampleSec),
  );
  const one = read(table, "--from", instant, "--to", instant, "--absolute");
  const raw = ok("data", "sample", enabled, result, volts, "--at", instant, "--absolute");
  assert.deepEqual(one.items, [{ time: event.sampleSec, values: raw.items.map((item) => item.value) }]);
  assert.deepEqual(one.items[0].values.slice(0, 2), [false, "CANCELLED"]);
  assert.deepEqual(read(table, ...range, "--offset", "3", "--limit", "1").items, one.items);

  assert.equal(read(messages, ...range).total, 0); // Existing !CANCEL filter.
  for (const args of [[], ["--at", instant, "--absolute"]]) {
    const outside = read(graph, ...args);
    assert.equal(outside.ready, false);
    assert.deepEqual(outside.visible, before.time.visible);
    assert.equal(outside.data, undefined);
  }
  fails("USAGE", "view", "read", "--tab", graph, ...range);
  fails("OUT_OF_RANGE", "view", "read", "--tab", table, "--from", "0", "--to", "1000");
  const after = ok("snapshot");
  assert.deepEqual(after.time, before.time);
  assert.deepEqual(after.view, before.view);
  assert.deepEqual(after.tabs, before.tabs);

  ok("view", "set", "--tab", messages, "--set", "filter=cancel");
  assert.deepEqual(
    read(messages, ...range).items.map((line) => line.value),
    ["CANCELLED"],
  );
  ok("time", "range", "61.95", "62.1");
  const inside = read(graph, "--at", String(event.relativeSec));
  assert.equal(inside.ready, true);
  assert.equal(inside.data.leftFields[0].value, raw.items[2].value);
  assert.equal(inside.data.discreteFields[0].value, JSON.stringify(event.value));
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
  assert.equal(ok("source", "connect", "--address", "127.0.0.1", "--dry-run").target, "robot");
  assert.equal(ok("source", "status").state, "indexed");
  assert.equal(ok("data", "sample", key, "/DriverStation/Enabled", "--at", "30").items[0].value, "SUCCESS");
  assert.equal(ok("data", "describe", "/Drive/State/ModuleTargets").structured, "SwerveModuleVelocity[]");
  assert.ok(ok("data", "tree", "--prefix", "/Drive").items.some((v) => v.name === "State"));
  assert.ok(ok("time", "segments").segments.some((v) => v.mode === "auto"));
  ok("time", "seek", "30");
  assert.equal(ok("time", "step", "-1").steps, -1);
  ok("time", "seek", "30");
  const opened = {};
  for (const item of ok("tab", "types")) {
    if (item.creatable) opened[item.type] = ok("tab", "add", item.type).id;
    else ok("tab", "select", before.tabs[0].id);
    assert.equal(ok("view", "show").type, item.type);
    assert.equal(ok("view", "options").type, item.type);
    assert.equal(ok("view", "read").type, item.type);
  }
  assert.equal(ok("tab", "add", "metadata").id, opened.metadata);
  assert.equal(ok("tab", "add", "metadata").reused, true);
  assert.ok(ok("view", "read", "--match", "ProjectName").items.length);
  ok("tab", "move", opened.swerve, "--after", opened.metadata);
  ok("tab", "select", opened.swerve);
  ok("view", "bind", "/Drive/State/ModuleTargets", "--as", "module-velocities", "--set", "color=#0000ff");
  ok("view", "bind", "/Drive/State/ModuleVelocities", "--as", "module-velocities");
  ok("view", "bind", "/Drive/State/RawHeading", "--as", "rotation");
  fails("TYPE", "view", "bind", "/Drive/State/ModulePositions", "--as", "module-velocities");
  const direction = ok("view", "read", "--at", "31");
  assert.equal(direction.data.moduleVelocities.length, 2);
  assert.equal(direction.data.moduleVelocities[0].values.length, 4);
  assert.equal(ok("time", "status").relativeSec, 30);
  const state = ok("view", "show");
  ok("view", "set", "--set", "sizeX=0.72", "--set", "maxSpeed=6", "--if-revision", state.revision);
  fails("STALE_REF", "view", "set", "--set", "sizeX=0.4", "--if-revision", state.revision);
  ok("view", "set", "--tab", opened.joysticks, "--set", "slot0=Generic Joystick");
  assert.equal(ok("view", "read", "--tab", opened.joysticks).data[0].configured, true);
  ok("tab", "select", opened.console);
  ok("view", "bind", key, "--as", "message");
  ok("view", "set", "--set", "filter=!CANCEL", "--set", "highlight=true");
  assert.equal(ok("view", "read").total, 1);
  const text = path.join(home, "console.txt");
  assert.equal(ok("view", "export", text, "--filtered").lines, 1);
  assert.match(fs.readFileSync(text, "utf8"), /SUCCESS/);
  checkEventReview(opened, key);
  const mixed = path.join(home, "mixed.json");
  ok("layout", "save", mixed);
  const inspected = ok("layout", "inspect", mixed);
  assert.equal(new Set(inspected.hubs[0].tabs.map((v) => v.type)).size, 13);
  const preflight = ok("layout", "load", mixed, "--dry-run");
  ok("tab", "select", opened.swerve);
  fails("STALE_REF", "layout", "load", mixed, "--if-revision", preflight.revision);
  assert.equal(ok("layout", "load", mixed).selected, opened.console);
  assert.equal(ok("view", "show", "--tab", opened.swerve).settings.sizeX, 0.72);
  assert.equal(ok("view", "show", "--tab", opened.console).settings.highlight, true);
  const combined = ok("source", "open", log, copy);
  assert.deepEqual(
    combined.sources.map((s) => s.prefix),
    ["/Log0", "/Log1"],
  );
  ok("tab", "select", opened.statistics);
  const recipe = path.join(home, "errors.json");
  fs.writeFileSync(
    recipe,
    JSON.stringify({
      version: 1,
      type: "statistics",
      bindings: [
        { ref: "a", key: "/Log0/Drive/State/BatteryVolts", as: "reference" },
        { parent: "a", key: "/Log1/Drive/State/BatteryVolts", as: "absolute-error" },
      ],
    }),
  );
  ok("view", "apply", recipe);
  assert.ok(ok("view", "apply", recipe).unchanged);
  const stats = ok("view", "read").data.fields[0].stats;
  assert.ok(stats.count > 0);
  assert.equal(stats.max, 0);
  ok("source", "open", log);
  const csv = path.join(home, "test.csv");
  ok("data", "export", csv, "--format", "csv-list", "--prefix", key, "--timeout", "60000");
  const rows = fs.readFileSync(csv, "utf8").split("\n");
  assert.match(rows[1], /SUCCESS/);
  assert.match(rows[2], /CANCELLED/);
  console.log("Desktop artifacts:", home);
});
