import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { Client } from "../dist/cdp/client.js";
import { hubTargets, select } from "../dist/cdp/discovery.js";
import { clock } from "../dist/core/result.js";
import { data } from "../dist/advantagescope/data.js";
import { exportData } from "../dist/commands/export.js";
import { save, readLog, readLayout } from "../dist/commands/files.js";
import { stateRoot } from "../dist/session/platform.js";
import { layout } from "../dist/advantagescope/layout.js";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ascope-core-"));

test("filter non-Hub, remote endpoint, ambiguous window and stale ID", () => {
  const hub = {
    type: "page",
    id: "AA",
    title: "",
    url: "file:///Applications/AdvantageScope.app/Contents/Resources/app.asar/www/hub.html",
    webSocketDebuggerUrl: "ws://127.0.0.1:9876/devtools/page/AA",
  };
  const all = [
    hub,
    { ...hub, url: hub.url.replace("hub", "betaWelcome") },
    { ...hub, type: "other" },
    { ...hub, webSocketDebuggerUrl: "ws://localhost:9877/devtools/page/AA" },
    { ...hub, url: "https://example.com/hub.html" },
  ];
  assert.deepEqual(hubTargets(all, 9876), [hub]);
  assert.throws(() => select([]), { code: "WINDOW" });
  assert.throws(() => select([hub], "B"), { code: "WINDOW" });
  assert.throws(() => select([hub, hub]), { code: "WINDOW" });
  assert.equal(select([hub, { ...hub, id: "B" }], "B").id, "B");
});

test("socket close rejects the pending call without replay", async (t) => {
  const original = global.WebSocket;
  t.after(() => (global.WebSocket = original));
  let sends = 0;
  global.WebSocket = class {
    static OPEN = 1;
    readyState = 1;
    constructor() {
      queueMicrotask(() => this.onopen());
    }
    send() {
      sends++;
      this.readyState = 3;
      this.onclose();
    }
  };
  const c = await Client.connect({ webSocketDebuggerUrl: "local" }, clock(200));
  await assert.rejects(
    c.call(() => 0),
    { code: "DISCONNECTED" },
  );
  assert.equal(sends, 1);
});

test("timestamp boundaries, empty and nonfinite data and paging", async (t) => {
  const key = '/quote "\n';
  const field = {
    getTimestamps: () => [10, 11, 12, 13, 14, 15],
    data: { values: [false, 0, [], Infinity, "", NaN] },
  };
  const log = {
    getFieldKeys: () => [key],
    getField: () => field,
    getType: () => 2,
    getTimestampRange: () => [9, 15],
  };
  global.window = {
    log,
    selection: { getCurrentLiveTime: () => null },
    getLoadingFields: () => new Set(),
  };
  t.after(() => delete global.window);
  const get = (at) => data({ command: "data get", words: [key], opts: { at }, timeout: 30 });
  assert.equal((await get(0)).error, "NO_SAMPLE");
  assert.equal((await get(1)).value, false);
  assert.equal((await get(2.1)).value, 0);
  assert.deepEqual((await get(3)).value, []);
  assert.deepEqual((await get(4)).value, { nonFinite: "Infinity" });
  assert.equal((await get(5)).value, "");
  const series = await data({
    command: "data series",
    words: [key],
    opts: { from: 1, to: 4, offset: 1, limit: 2 },
    timeout: 30,
  });
  assert.deepEqual(
    series.items.map((i) => i.value),
    [0, []],
  );
  assert.equal(series.truncated, true);
  field.data.values[0] = "a".repeat(1024 * 1024);
  assert.equal((await get(1)).error, "TOO_LARGE");
});

test("sample series preserves repeats, change time, interval and pagination", async (t) => {
  const key = "/value";
  const field = { getTimestamps: () => [10, 13], data: { values: [0, 1] } };
  global.window = {
    log: {
      getFieldKeys: () => [key],
      getField: () => field,
      getType: () => 2,
      getTimestampRange: () => [10, 14],
      getSampleTimestamps: (keys, from, to) => {
        assert.deepEqual(keys, [key]);
        return [10, 11, 12, 13, 14].filter((x) => from <= x && x <= to);
      },
    },
    selection: { getCurrentLiveTime: () => null },
    getLoadingFields: () => new Set(),
  };
  t.after(() => delete global.window);
  const query = (opts) => data({ command: "data series", words: [key], opts, timeout: 30 });
  const changes = await query({ from: 1, to: 4 });
  assert.equal(changes.total, 1);
  const all = await query({ from: 1, to: 4, sampling: "samples", limit: 2, offset: 1 });
  assert.equal(all.total, 4);
  assert.equal(all.truncated, true);
  assert.deepEqual(all.items, [
    { sampleSec: 12, relativeSec: 2, value: 0, valueChangedSec: 10 },
    { sampleSec: 13, relativeSec: 3, value: 1, valueChangedSec: 13 },
  ]);
});

test("export accepts all-samples modes and rejects removed or invalid modes before writing", async () => {
  const client = {
    native: async (name, request) => {
      assert.equal(name, "encode");
      assert.equal(request.opts.sampling, "samples");
      return { error: "SOURCE_NOT_READY" };
    },
  };
  for (const format of ["csv-table", "csv-list", "wpilog", "mcap"]) {
    const file = path.join(temp, "sample." + (format.startsWith("csv") ? "csv" : format));
    const send = (opts) => exportData(client, { words: [file], opts: { format, ...opts } });
    assert.equal((await send({ sampling: "samples" })).error, "SOURCE_NOT_READY");
    await assert.rejects(send({ sampling: "akit" }), /Beta 2 removed akit/);
    if (format !== "csv-table")
      await assert.rejects(send({ sampling: "fixed", "period-ms": 20 }), { code: "USAGE" });
    await assert.rejects(send({ sampling: "samples", "period-ms": 20 }), { code: "USAGE" });
    assert.equal(fs.existsSync(file), false);
  }
});

test("empty field request restores temporary tab and reports unready", async (t) => {
  const field = { getTimestamps: () => [] };
  const tabList = [{ controller: { UUID: "a" } }];
  const tabs = {
    tabList,
    getActiveFields: () => new Set(),
    activeSatellites: [],
    getSelectedTab: () => tabList.length - 1,
    setSelected() {},
    close: (i) => tabList.splice(i, 1),
    addTab() {
      tabList.push({ controller: { UUID: "b", restoreState() {}, saveState: () => ["k"] } });
    },
  };
  global.window = {
    tabs,
    log: {
      getFieldKeys: () => ["k"],
      getField: () => field,
      getTimestampRange: () => [0, 1],
      getType: () => 2,
    },
    selection: { getCurrentLiveTime: () => null },
  };
  t.after(() => delete global.window);
  const result = await data({ command: "data get", words: ["k"], opts: { at: 1 }, timeout: 5 });
  assert.equal(result.error, "DATA_NOT_READY");
  assert.equal(tabList.length, 1);
});

test("layout rejects incompatible window set before applying", (t) => {
  global.window = {
    tabs: { saveState: () => ({}), activeSatellites: [] },
    sidebar: { saveState: () => ({}) },
    appVersion: "x",
  };
  t.after(() => delete global.window);
  for (const input of [
    { version: "x", hubs: [{}, {}], satellites: [] },
    { version: "x", hubs: [{}], satellites: [{}] },
    { version: "old" },
  ]) {
    assert.equal(layout({ command: "layout load", layout: input }).error, "INVALID_LAYOUT");
  }
});

test("skill is idempotent, avoids collisions and symlinks", () => {
  const install = (home, ...args) => {
    const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: home, XDG_STATE_HOME: home };
    const res = spawnSync(process.execPath, ["dist/cli.js", "skill", "install", "--json", ...args], {
      env,
      encoding: "utf8",
    });
    assert.equal(res.stderr, "");
    return JSON.parse(res.stdout);
  };
  const project = path.join(temp, "project");
  fs.mkdirSync(project);
  for (const args of [
    ["--project", project],
    ["--user", "--project", project],
  ]) {
    const rejected = install(temp, ...args);
    assert.equal(rejected.error.code, "USAGE");
    assert.match(rejected.error.message, /ascope skill install/);
    for (const home of [temp, project]) assert.equal(fs.existsSync(path.join(home, ".agents")), false);
  }
  const dest = install(temp).data;
  assert.equal(dest.path, path.join(temp, ".agents", "skills", "ascope"));
  assert.ok(install(temp, "--user").data.unchanged);
  fs.writeFileSync(path.join(dest.path, "SKILL.md"), "user");
  assert.equal(install(temp).error.code, "CONFLICT");
  const nested = path.join(temp, "second");
  fs.mkdirSync(nested);
  fs.symlinkSync(dest.path, path.join(nested, ".agents"), "junction");
  assert.equal(install(nested).error.code, "CONFLICT");
});

test("file header, layout parse and write protection", () => {
  const file = path.join(temp, "sample.wpilog");
  fs.writeFileSync(file, "broken");
  assert.throws(() => readLog(file), { code: "INVALID_LOG" });
  assert.throws(() => readLayout(file), { code: "INVALID_LAYOUT" });
  const target = path.join(temp, "layout.json");
  save(target, "{}", false);
  assert.throws(() => save(target, "x", false), { code: "EEXIST" });
  const symlink = path.join(temp, "symlink.json");
  if (process.platform === "win32") fs.linkSync(target, symlink);
  else fs.symlinkSync(target, symlink);
  assert.throws(() => save(symlink, "x", true), { code: "FILE_ERROR" });
  assert.equal(fs.readFileSync(target, "utf8"), "{}");
});

test("structured failures, ownership collision and help without application", () => {
  const env = { ...process.env, HOME: temp, USERPROFILE: temp, LOCALAPPDATA: temp, XDG_STATE_HOME: temp };
  function run(code, ...args) {
    const p = spawnSync(process.execPath, ["dist/cli.js", "--json", ...args], { env, encoding: "utf8" });
    assert.equal(p.status, code, p.stdout);
    assert.equal(p.stderr, "");
    return JSON.parse(p.stdout);
  }
  assert.equal(run(2, "time", "seek", "bad").error.code, "USAGE");
  assert.equal(run(3, "doctor", "--app", temp).error.code, "APP_PATH");
  assert.equal(run(3, "snapshot").error.code, "CONNECTION");
  assert.match(run(0, "data", "--help").data, /series/);
  const base = stateRoot(temp, env);
  const dir = path.join(base, "sessions/default");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "owner.json"), JSON.stringify({ pid: process.pid, identity: "stale" }));
  assert.equal(run(3, "app", "stop").error.code, "CONNECTION");
  fs.writeFileSync(path.join(base, "session-default.lock"), String(process.pid));
  assert.equal(run(5, "snapshot").error.code, "BUSY");
});

test("a disconnected Hub cannot return old data as a new sample", async (t) => {
  global.window = { log: { getFieldKeys: () => ["k"] } };
  global.document = { title: "127.0.0.1 (Searching) — AdvantageScope" };
  t.after(() => {
    delete global.window;
    delete global.document;
  });
  assert.equal(
    (await data({ command: "data get", words: ["k"], opts: {}, timeout: 50 })).error,
    "SOURCE_NOT_READY",
  );
});
