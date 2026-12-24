import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as operations from "../dist/advantagescope/operations.js";
import { declaration } from "../dist/cdp/renderer.js";
import { Tab, types } from "../dist/core/catalog.js";
import { parse } from "../dist/core/arguments.js";
import { commands } from "../dist/core/commands.js";
import { operationFor } from "../dist/commands/dispatch.js";

// Execute the shipped declarations in a fresh realm. Importing the TS modules
// directly would hide missing dependencies that only fail inside Electron.
function renderer(name, window = {}) {
  return runInNewContext("(" + declaration(name) + ")", {
    window,
    structuredClone,
    TextEncoder,
    performance,
  });
}

test("every renderer entry ships as a standalone function and unknown names fail closed", () => {
  for (const name of Object.keys(operations)) assert.equal(typeof renderer(name), "function", name);
  for (const name of ["toString", "../cli", "__proto__"])
    assert.throws(() => declaration(name), /Unknown renderer/);
});

test("command families map to bundled operations and help stays reachable", () => {
  for (const command of Object.keys(commands)) {
    assert.ok(parse([...command.split(" "), "--help"]).help.includes("ascope " + command));
    if (
      /^(app (start|status|stop)|skill |update|doctor|window (list|close|set)|source (?!list|status)|data export|screenshot|tab types|layout inspect)/.test(
        command,
      )
    )
      continue;
    assert.ok(Object.hasOwn(operations, operationFor(command)), command);
  }
  assert.equal(operationFor("video sync"), "readView");
  assert.equal(operationFor("view apply"), "view");
  assert.throws(() => operationFor("unexpected action"), { code: "UNSUPPORTED" });
});

test("layout validation runs identically offline and in the isolated renderer", () => {
  const fixed = {
    type: Tab.documentation,
    controllerUUID: "doc",
    title: "",
    controlsHeight: 0,
    controller: null,
    renderer: "",
  };
  const state = { sidebar: { width: 125, expanded: [] }, tabs: { selected: 0, tabs: [fixed] } };
  const request = {
    command: "layout inspect",
    types,
    layout: { version: "Test", satellites: [], hubs: [{ state }] },
  };
  const inspect = renderer("layout");
  for (const type of [Tab.documentation, Tab.metadata, 999]) {
    fixed.type = type;
    assert.deepEqual(structuredClone(inspect(request)), operations.layout(request));
  }
});

test("Beta 2 native field2d renderer state is validated without accepting malformed camera data", () => {
  const doc = {
    type: Tab.documentation,
    controllerUUID: "doc",
    title: "",
    controlsHeight: 0,
    controller: null,
    renderer: "",
  };
  const camera = { zoom: 1, pan: [0, 0], trackingMode: 0, isFTC: false };
  const field = {
    type: Tab.field2d,
    controllerUUID: "field",
    title: "",
    controlsHeight: 0,
    controller: { sources: [], field: "FRC:Evergreen", orientation: 0, size: "large" },
    renderer: camera,
  };
  const inspect = (value) =>
    operations.layout({
      command: "layout inspect",
      types,
      layout: {
        version: "27.0.0-beta-2",
        satellites: [],
        hubs: [
          {
            state: {
              sidebar: { width: 125, expanded: [] },
              tabs: { selected: 1, tabs: [doc, { ...field, renderer: value }] },
            },
          },
        ],
      },
    });
  assert.equal(inspect(camera).hubs[0].tabs[1].type, "field2d");
  for (const malformed of [
    { ...camera, zoom: -1 },
    { ...camera, pan: [0] },
    { ...camera, trackingMode: 3 },
    { ...camera, isFTC: "false" },
  ])
    assert.equal(inspect(malformed).error, "INVALID_LAYOUT");
});

test("layout captures a queued Beta 2 documentation hash as the native clean path", () => {
  const doc = {
    type: Tab.documentation,
    controllerUUID: "doc",
    title: "",
    controlsHeight: 0,
    controller: null,
    renderer: "/",
  };
  let cleaned;
  const original = { selected: 0, tabs: [doc] };
  const run = renderer("layout", {
    appVersion: "27.0.0-beta-2",
    tabs: {
      activeSatellites: [],
      saveState: () => structuredClone(original),
      tabList: [
        {
          renderer: {
            stateQueue: "#/other-language/example",
            cleanHash(hash) {
              cleaned = hash;
              return "/example";
            },
          },
        },
      ],
    },
    sidebar: { saveState: () => ({ width: 125, expanded: [] }) },
    screenX: 0,
    screenY: 0,
    outerWidth: 800,
    outerHeight: 400,
  });
  const result = run({ command: "layout save", types }, {});
  assert.equal(result.file.hubs[0].state.tabs.tabs[0].renderer, "/example");
  assert.equal(cleaned, "#/other-language/example");
  assert.equal(doc.renderer, "/");
});

test("bundled view edits preview without writing, reject stale writes and roll back a failed readback", () => {
  let state = ["old"];
  const writes = [];
  const controller = {
    UUID: "table",
    saveState: () => state,
    restoreState: (value) => {
      writes.push(value);
      state = writes.length === 1 ? ["unexpected"] : value;
    },
  };
  const tab = { type: Tab.table, controller, renderer: { saveState: () => null } };
  const view = renderer("view", {
    assets: { robots: [], field3ds: [] },
    tabs: { tabList: [tab], getSelectedTab: () => 0, activeSatellites: [] },
    log: { getFieldKeys: () => ["new"], getStructuredType: () => null, getType: () => 2 },
  });
  const recipe = { version: 1, type: "table", bindings: [{ as: "column", key: "new" }] };
  const apply = (opts) =>
    view({ command: "view apply", words: [], opts, types, recipe }, { revision: JSON.stringify });
  const preview = apply({ "dry-run": true });
  assert.equal(preview.proposed.bindings.length, 2);
  assert.equal(apply({ "if-revision": "stale" }).error, "STALE_REF");
  assert.equal(writes.length, 0);
  const result = apply({ "if-revision": preview.revision });
  assert.equal(result.error, "NOT_APPLIED");
  assert.match(result.message, /restored: true/);
  assert.deepEqual(writes, [["old", "new"], ["old"]]);
  assert.deepEqual(state, ["old"]);
});

test("source acknowledgements cannot overwrite a different connection or reset newer logs", () => {
  const calls = [];
  const window = { selection: { pause: () => calls.push("pause"), goIdle: () => calls.push("idle") } };
  const attach = renderer("attachLive", window);
  const finish = renderer("finishOpen", window);
  const native = {
    liveActive: true,
    liveSource: { address: "127.0.0.1" },
    historicalSources: [{ source: { UUID: "log" } }],
  };
  assert.equal(attach({ address: "other" }, native), false);
  assert.equal(window.__ascopeLive, undefined);
  assert.equal(attach({ address: "127.0.0.1" }, native), true);
  assert.equal(window.__ascopeLive.source, native.liveSource);
  assert.equal(finish(["log"], native), false);
  native.liveActive = false;
  assert.equal(finish(["old"], native), false);
  assert.deepEqual(calls, []);
  assert.equal(finish(["log"], native), true);
  assert.deepEqual(calls, ["pause", "idle"]);
});

function readFixture(tab, log = {}) {
  const window = {
    tabs: { tabList: [tab], getSelectedTab: () => 0 },
    log: { getTimestampRange: () => [100, 120], ...log },
    selection: { getRenderTime: () => 115 },
    getLoadingFields: () => new Set(),
  };
  const read = renderer("readView", window);
  return async (opts, native = { historicalSources: [] }) =>
    structuredClone(await read({ command: "view read", types, opts, timeout: 100 }, native));
}

test("Table pages only changes in the interval, holding earlier values and excluding future ones", async () => {
  const fields = {
    a: { getTimestamps: () => [101, 109], data: { values: [0, 2] } },
    b: { getTimestamps: () => [105, 110], data: { values: [false, true] } },
  };
  const read = readFixture(
    { type: Tab.table, controller: { UUID: "t", saveState: () => ["a", "b"] } },
    { getTimestamps: () => [101, 105, 109, 110], getField: (key) => fields[key] },
  );
  const first = await read({ from: "5", to: "9", limit: "1" });
  assert.deepEqual([first.fromSec, first.toSec, first.timeSec], [105, 109, 115]);
  assert.deepEqual(first.items, [{ time: 105, values: [0, false] }]);
  assert.equal(first.total, 2);
  assert.equal(first.truncated, true);
  const next = await read({ absolute: true, from: "105", to: "109", offset: "1" });
  assert.deepEqual(next.items, [{ time: 109, values: [2, false] }]);
  assert.equal(next.truncated, false);
  assert.deepEqual((await read({ from: "5", to: "9", offset: "3" })).items, []);
  const empty = await read({ from: "6", to: "8" });
  assert.equal(empty.ready, true);
  assert.equal(empty.total, 0);
  const all = await read({});
  assert.equal(all.total, 4);
  assert.equal("fromSec" in all, false);
  assert.deepEqual(all.items[0].values, [0, null]);
  fields.a.data.values[1] = "x".repeat(2 ** 20);
  assert.equal((await read({ from: "9", to: "9" })).error, "TOO_LARGE");
});

test("Console keeps tied timestamps and applies the current text filter before paging", async () => {
  const lines = [
    { timestamp: 101, value: "warning before" },
    { timestamp: 102, value: "Warning 1", isWarning: true },
    { timestamp: 102, value: "debug" },
    { timestamp: 102, value: "warning 2" },
    { timestamp: 104, value: "warning after" },
  ];
  const input = { value: "!DEBUG" };
  const read = readFixture({
    type: Tab.console,
    controller: { UUID: "c", getCommand: () => ({ keyAvailable: true, key: "msg", lines }) },
    renderer: { FILTER_INPUT: input },
  });
  const interval = { from: "2", to: "2", limit: "1" };
  const first = await read(interval);
  assert.equal(first.total, 2);
  assert.equal(first.truncated, true);
  assert.deepEqual(first.items, [lines[1]]);
  assert.deepEqual((await read({ ...interval, offset: "1" })).items, [lines[3]]);
  assert.equal(input.value, "!DEBUG");
  input.value = "DeBug";
  assert.deepEqual((await read({ ...interval, absolute: true, from: "102", to: "104" })).items, [lines[2]]);
  assert.equal((await read({ from: "3", to: "4" })).total, 0);
  assert.equal((await read({ from: "-1", to: "0" })).error, "OUT_OF_RANGE");
  assert.equal((await read({ from: "0", to: "21" })).error, "OUT_OF_RANGE");
});

test("ranged reads reject a source that is disconnected or replaced during decoding", async () => {
  const tab = { type: Tab.table, controller: { UUID: "t" } };
  const window = {
    tabs: { tabList: [tab], getSelectedTab: () => 0 },
    log: { getTimestampRange: () => [0, 10] },
    getLoadingFields: () => new Set(),
  };
  const read = renderer("readView", window);
  const request = { command: "view read", types, opts: { from: "1", to: "2" }, timeout: 100 };
  const stopped = { liveActive: true, liveSource: { status: 4 }, historicalSources: [] };
  assert.equal((await read(request, stopped)).error, "SOURCE_NOT_READY");
  const source = {
    status: 4,
    updateFieldRequest() {
      window.log = { ...window.log };
    },
  };
  assert.equal((await read(request, { historicalSources: [{ source }] })).error, "SOURCE_CHANGED");
});

test("a graph never presents a clipped trace as the value at an off-screen time", async () => {
  const read = readFixture(
    {
      type: Tab.graph,
      controller: {
        UUID: "g",
        saveState: () => ({
          leftSources: [{ visible: true, logKey: "x" }],
          rightSources: [],
          discreteSources: [],
        }),
        getCommand: () => ({
          timeRange: [105, 110],
          leftFields: [{ timestamps: [105, 109], values: [5, 9] }],
          rightFields: [],
          discreteFields: [],
        }),
      },
    },
    { getFieldKeys: () => ["x"] },
  );
  for (const opts of [{}, { at: "4" }, { at: "111", absolute: true }]) {
    const result = await read(opts);
    assert.equal(result.ready, false);
    assert.deepEqual(result.visible, [105, 110]);
    assert.match(result.reason, /data sample/);
    assert.equal("data" in result, false);
  }
  assert.equal((await read({ at: "5" })).data.leftFields[0].value, 5);
  assert.equal((await read({ at: "10" })).data.leftFields[0].value, 9);
  assert.equal((await read({ from: "5", to: "10" })).error, "USAGE");
  assert.equal((await read({ at: "25" })).error, "OUT_OF_RANGE");
  assert.equal((await read({}, { liveActive: true, liveSource: { status: 1 } })).error, "SOURCE_NOT_READY");
});

test("Beta 2 sample markers use change timestamps for their values", async () => {
  const read = readFixture(
    {
      type: Tab.graph,
      controller: {
        UUID: "g",
        saveState: () => ({
          leftSources: [],
          rightSources: [],
          discreteSources: [{ visible: true, logKey: "x" }],
        }),
        getCommand: () => ({
          timeRange: [105, 110],
          leftFields: [],
          rightFields: [],
          discreteFields: [
            {
              type: "samples",
              timestamps: [105, 106, 107, 108, 109],
              changeTimestamps: [104, 109],
              values: ["old", "new"],
            },
          ],
          commands: [{ name: "test command", start: 105, end: 109 }],
        }),
      },
    },
    { getFieldKeys: () => ["x"] },
  );
  const result = await read({ at: "8" });
  assert.equal(result.data.discreteFields[0].sampleSec, 108);
  assert.equal(result.data.discreteFields[0].valueChangedSec, 104);
  assert.equal(result.data.discreteFields[0].value, "old");
  assert.equal(result.data.commands[0].name, "test command");
});

test("live follow samples once at the live clock even when the buffer ends earlier", async () => {
  let mode = 3,
    clockReads = 0;
  const fields = {
    goal: { getTimestamps: () => [104], data: { values: [1.1] } },
    position: { getTimestamps: () => [105], data: { values: [1.07] } },
    empty: { getTimestamps: () => [], data: { values: [] } },
  };
  const window = {
    selection: {
      getMode: () => mode,
      getSelectedTime: () => 105.02,
      getCurrentLiveTime: () => 105.02 + clockReads++,
    },
    log: {
      getFieldKeys: () => Object.keys(fields),
      getTimestampRange: () => [100, 105],
      getField: (key) => fields[key],
      getType: () => 2,
    },
    getLoadingFields: () => new Set(),
  };
  const data = renderer("data", window);
  const native = { liveActive: true, liveSource: { status: 2 }, historicalSources: [] };
  const sample = (opts = {}) =>
    data({ command: "data sample", words: ["goal", "position", "empty", "missing"], opts }, native);
  const result = structuredClone(await sample());
  assert.equal(result.requestedSec, 105.02);
  assert.equal(clockReads, 1);
  assert.deepEqual(result.items, [
    { key: "goal", value: 1.1, sampleSec: 104, relativeSec: 4 },
    { key: "position", value: 1.07, sampleSec: 105, relativeSec: 5 },
    { key: "empty", reason: "DATA_NOT_READY" },
    { key: "missing", reason: "NO_KEY" },
  ]);
  assert.equal((await sample({ at: "5.02" })).error, "OUT_OF_RANGE");
  assert.equal((await sample({ at: "4" })).items[1].reason, "NO_SAMPLE");
  assert.equal((await sample({ at: "-1" })).error, "OUT_OF_RANGE");
  mode = 1;
  assert.equal((await sample()).error, "OUT_OF_RANGE");
  mode = 3;
  window.selection.getCurrentLiveTime = () => null;
  assert.equal((await sample()).error, "SOURCE_NOT_READY");
  window.selection.getCurrentLiveTime = () => 105.02;
  native.liveSource.status = 4;
  assert.equal((await sample()).error, "SOURCE_NOT_READY");
  native.liveActive = false;
  assert.equal((await sample()).error, "OUT_OF_RANGE");
});
