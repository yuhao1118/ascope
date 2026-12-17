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
  return runInNewContext("(" + declaration(name) + ")", { window, structuredClone, TextEncoder });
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
