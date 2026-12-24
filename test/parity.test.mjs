import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../dist/core/arguments.js";
import { catalog, types, modes } from "../dist/core/catalog.js";
import { changeSource } from "../dist/advantagescope/source.js";
import { layout } from "../dist/advantagescope/layout.js";
import { view } from "../dist/advantagescope/view.js";
import { workspace } from "../dist/advantagescope/workspace.js";
import { readView } from "../dist/advantagescope/read.js";

test("twelve creatable types, one fixed page and Metadata singleton", () => {
  assert.equal(catalog.filter((x) => x.creatable).length, 12);
  assert.deepEqual(
    catalog.filter((x) => x.singleton).map((x) => x.type),
    ["documentation", "metadata"],
  );
  for (const { type } of catalog.slice(1)) assert.equal(parse(["tab", "add", type]).words[0], type);
  assert.throws(() => parse(["tab", "add", "documentation"]), { code: "USAGE" });
});

test("explicit targets, repeatable settings and safe recipes", () => {
  const args = parse(["view", "set", "--set", "filter=a=b", "--set", "highlight=true"]);
  assert.equal(args.settings.filter, "a=b");
  assert.deepEqual(parse(["source", "open", "a", "b"]).words, ["a", "b"]);
  assert.equal(+parse(["time", "step", "-1"]).words[0], -1);
  assert.deepEqual(parse("data export a.csv --prefix a --format csv-list --prefix b".split(" ")).prefixes, [
    "a",
    "b",
  ]);
  for (const text of [
    "view set --set x=1 --set x=2",
    "view set --set __proto__=x",
    "view move b",
    "view clear",
    "time step 1.2",
    "source sim --address robot.local",
    "source connect --address user:pass@host",
    "source connect --mode unknown",
    "source connect --systemcore wifi --address robot.local",
    "window close",
    "window reload --window a",
    "source publish",
    "source download",
    "video youtube",
    "video open url",
    "tuning start",
    "xr start",
  ])
    assert.throws(() => parse(text.split(" ")), { code: "USAGE" }, text);
});

function target(t, extra = {}) {
  global.window = extra;
  t.after(() => delete global.window);
  return extra;
}

test("robot preview and sim isolation, per-call address and mode do not change preferences", (t) => {
  const seen = [];
  const preferences = { robotAddress: "robot.local", liveMode: "nt4", systemcoreStaticAddress: "usb" };
  const w = target(t, {
    platform: "linux",
    sidebar: {},
    preferences,
    messagePort: { onmessage: ({ data }) => seen.push([data, { ...w.preferences }]) },
  });
  const n = {
    historicalSources: [],
    isExporting: false,
    getRobotAddress: (p) => (p.systemcoreStaticAddress === "usb" ? "172.27.0.1" : p.robotAddress),
  };
  const invoke = (command, opts) => changeSource({ command, opts, words: [], modes }, n);
  assert.equal(invoke("source connect", { "dry-run": true }).address, "172.27.0.1");
  assert.equal(seen.length, 0);
  assert.equal(invoke("source sim", {}).plan.address, "127.0.0.1");
  assert.equal(
    invoke("source connect", { address: "robot.test", mode: "nt4-akit" }).plan.address,
    "robot.test",
  );
  assert.deepEqual(
    seen.map(([msg]) => msg),
    [
      { name: "start-live", data: "sim" },
      { name: "start-live", data: "robot" },
    ],
  );
  assert.equal(seen[1][1].liveMode, "nt4-akit");
  assert.equal(seen[1][1].systemcoreStaticAddress, "");
  assert.equal(w.preferences, preferences);
  assert.equal(invoke("source disconnect", {}).error, "UNSUPPORTED");
  w.sidebar.isTuningMode = true;
  assert.equal(invoke("source connect", {}).error, "PROTECTED");
  assert.equal(seen.length, 2);
});

test("offline inspection rejects malformed, orphan and duplicated tabs", () => {
  const fixed = {
    type: 0,
    controllerUUID: "a",
    title: "",
    controlsHeight: 0,
    controller: null,
    renderer: "",
  };
  const meta = { ...fixed, type: 12, renderer: null, controllerUUID: "b" };
  const inspect = (tabs) =>
    layout({
      command: "layout inspect",
      types,
      layout: {
        version: "test",
        satellites: [],
        hubs: [{ state: { sidebar: { width: 100, expanded: [] }, tabs: { selected: 0, tabs } } }],
      },
    });
  assert.equal(inspect([fixed, meta]).hubs[0].tabs[1].type, "metadata");
  for (const tabs of [
    [meta],
    [fixed, fixed],
    [fixed, meta, { ...meta, controllerUUID: "c" }],
    [fixed, { ...meta, type: 99 }],
    [fixed, { ...meta, type: 8, controller: [] }],
    [fixed, { ...meta, type: 6, controller: { sources: [{ type: "absoluteError" }] } }],
  ])
    assert.equal(inspect(tabs).error, "INVALID_LAYOUT");
});

test("hidden secret and external preference writes", async (t) => {
  target(t, { preferences: { theme: "dark", tbaApiKey: "sensitive" } });
  const request = (command, opts = {}) => workspace({ command, words: ["theme", "light"], modes, opts });
  assert.equal(JSON.stringify(await request("prefs list")).includes("sensitive"), false);
  assert.equal((await request("prefs set", { port: 123 })).error, "PROTECTED");
  assert.equal((await request("prefs set", { "dry-run": true })).old, "dark");
});

test("batch references, idempotence and rejection before write", (t) => {
  const spec = [
    { key: "reference", parentKey: "ref" },
    {
      key: "absoluteError",
      childOf: ["ref", "other"],
      options: [{ key: "sampling", values: ["time", "samples"] }],
    },
  ].map((x) => ({ options: [], ...x, sourceTypes: ["Number"] }));
  let state = { sources: [], timeRange: "visible", rangeMin: 0, rangeMax: 10, stepSize: 1 },
    writes = 0;
  const controller = {
    UUID: "s",
    sourceList: { config: { types: spec } },
    TIME_RANGE: { options: [{ value: "visible" }] },
    saveState: () => state,
    restoreState: (x) => {
      writes++;
      state = x;
    },
    MAX_BINS: 1000,
  };
  const tab = { controller, renderer: { saveState: () => null }, type: 6 };
  target(t, {
    assets: { field3ds: [], robots: [] },
    tabs: { tabList: [tab], getSelectedTab: () => 0, activeSatellites: [] },
    log: { getFieldKeys: () => ["a", "b"], getStructuredType: () => null, getType: () => 2 },
  });
  const recipe = {
    version: 1,
    type: "statistics",
    bindings: [
      { ref: "r", key: "a", as: "reference" },
      { parent: "r", key: "b", as: "absolute-error", options: { sampling: "samples" } },
    ],
  };
  const apply = (recipe, opts = {}) =>
    view({ command: "view apply", words: [], opts, types, recipe }, { revision: JSON.stringify });
  const plan = apply(recipe, { "dry-run": true });
  assert.equal(writes, 0);
  assert.equal(
    apply({ ...recipe, bindings: [...recipe.bindings, { key: "x", as: "reference" }] }).error,
    "NO_KEY",
  );
  assert.equal(writes, 0);
  const updated = apply(recipe, { "if-revision": plan.revision });
  assert.equal(updated.bindings[1].parent, updated.bindings[0].id);
  assert.equal(updated.bindings[1].options.sampling, "samples");
  assert.equal(apply(recipe, { "if-revision": plan.revision }).error, "STALE_REF");
  assert.equal(apply(recipe).unchanged, true);
  assert.equal(writes, 1);
});

test("Beta 2 camera vision parents work without allowing incompatible children", (t) => {
  const sourceTypes = ["Number"];
  const config = [
    { key: "robot", parentKey: "robot" },
    { key: "camera", parentKey: "camera" },
    { key: "vision", childOf: ["robot", "camera"] },
    { key: "rotationOverride", childOf: "robot" },
  ].map((x) => ({ ...x, sourceTypes, options: [] }));
  let state = { field: "FRC:Axes", sources: [], orientation: 0, size: "small" };
  const controller = {
    UUID: "field",
    FIELD_SELECT: { options: [{ value: "FRC:Axes" }] },
    sourceList: { config: { types: config } },
    saveState: () => state,
    restoreState: (value) => {
      state = value;
    },
  };
  const tab = { type: 2, controller, renderer: { saveState: () => null } };
  target(t, {
    assets: { field3ds: [], robots: [] },
    tabs: { tabList: [tab], getSelectedTab: () => 0, activeSatellites: [] },
    log: { getFieldKeys: () => ["a", "b", "c"], getStructuredType: () => null, getType: () => 2 },
  });
  const invoke = (request) =>
    view({ words: [], opts: {}, settings: {}, types, ...request }, { revision: JSON.stringify });
  const bindings = [
    { ref: "a", key: "a", as: "robot" },
    { key: "b", as: "vision", parent: "a" },
    { key: "c", as: "rotation", parent: "a" },
  ];
  const recipe = { version: 1, type: "field2d", bindings };
  const result = invoke({ command: "view apply", recipe });
  assert.equal(result.bindings[1].parent, result.bindings[0].id);
  const blocked = invoke({ command: "view edit", words: [result.bindings[0].id], opts: { as: "camera" } });
  assert.equal(blocked.error, "HAS_CHILDREN");
  assert.equal(state.sources[0].type, "robot");
  const camera = invoke({
    command: "view apply",
    recipe: {
      ...recipe,
      bindings: [
        { ref: "a", key: "a", as: "camera" },
        { key: "b", as: "vision", parent: "a" },
      ],
    },
  });
  assert.equal(camera.bindings[4].parent, camera.bindings[3].id);
});

test("video frame and sync state require loaded media, lock protects independent seek", async (t) => {
  const c = {
    UUID: "v",
    hasData: () => false,
    VIDEO_TIMELINE_INPUT: { value: "1", dispatchEvent() {} },
    fps: 30,
    updateButtons() {},
    autoEndFrame: 61,
  };
  target(t, {
    tabs: { tabList: [{ type: 7, controller: c }], getSelectedTab: () => 0 },
    log: { getTimestampRange: () => [0, 40] },
    selection: { getRenderTime: () => 5 },
  });
  const video = (command, word) =>
    readView(
      { command, words: [word], types, opts: {} },
      { getEnabledData: () => ({ timestamps: [0, 20], values: [true, false] }) },
    );
  assert.equal((await video("video status")).ready, false);
  assert.equal((await video("video play")).error, "DATA_NOT_READY");
  c.hasData = () => true;
  assert.equal((await video("video step", "2")).frame, 3);
  assert.equal((await video("video sync", "auto")).offsetSec, 18);
  assert.equal((await video("video seek", "5")).error, "PROTECTED");
});
