import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { createBeta2Fixture } from "./beta2-fixture.mjs";
import { assertMcapNumberSamples } from "./beta2-export.mjs";

// Explicitly opt in to the official Electron headless backend and its ordinary software GL
// driver. This is an externally attached test, not a managed app start or real-display test.
test("official Beta 2 Electron headless CLI smoke", { timeout: 120_000 }, async (t) => {
  assert.equal(process.platform, "linux");
  const executable = process.env.ASCOPE_APP;
  const bundles = process.env.ASCOPE_NATIVE_BUNDLES;
  assert.ok(executable && bundles, "Set ASCOPE_APP and ASCOPE_NATIVE_BUNDLES to official Beta 2 files");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ascope-beta2-"));
  const home = path.join(directory, "home");
  const profile = path.join(directory, "profile");
  const fixture = path.join(directory, "test.wpilog");
  fs.mkdirSync(home);
  const env = { ...process.env, HOME: home, XDG_STATE_HOME: home, XDG_CONFIG_HOME: home };
  const appLog = path.join(directory, "app.log");
  let child;
  let stopped;
  t.after(async () => {
    try {
      if (child?.pid && child.exitCode === null && child.signalCode === null) {
        child.kill("SIGTERM");
        await Promise.race([stopped, delay(3000)]);
        // Only terminate the explicitly spawned isolated process.
        if (child.exitCode === null && child.signalCode === null) {
          child.kill("SIGKILL");
          await stopped;
        }
      }
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  await createBeta2Fixture(bundles, fixture);
  const fd = fs.openSync(appLog, "w");
  child = spawn(
    executable,
    [
      "--user-data-dir=" + profile,
      "--remote-debugging-address=127.0.0.1",
      "--remote-debugging-port=0",
      "--ozone-platform=headless",
      "--use-gl=angle",
      "--use-angle=swiftshader",
    ],
    { env, stdio: ["ignore", fd, fd] },
  );
  fs.closeSync(fd);
  stopped = once(child, "exit").catch(() => undefined);

  const portFile = path.join(profile, "DevToolsActivePort");
  let port;
  const deadline = Date.now() + 20_000;
  function cli(...args) {
    const argv = [
      path.resolve(process.env.ASCOPE_BIN ?? "dist/cli.js"),
      ...args,
      "--port",
      port,
      "--timeout",
      "15000",
      "--json",
    ];
    const response = JSON.parse(
      execFileSync(process.execPath, argv, { env, encoding: "utf8", timeout: 20_000 }),
    );
    assert.equal(response.ok, true, args.join(" "));
    return response.data;
  }
  let ready = false;
  while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
    if (fs.existsSync(portFile)) {
      port = fs.readFileSync(portFile, "utf8").split("\n")[0];
      try {
        ready = cli("doctor").diagnostics.some((x) => x.compatible && x.version === "27.0.0-beta-2");
      } catch {
        /* The native Hub may still be initializing. */
      }
      if (ready) break;
    }
    await delay(250);
  }
  assert.equal(ready, true, fs.readFileSync(appLog, "utf8").slice(-4000));
  assert.equal(cli("snapshot").version, "27.0.0-beta-2");
  assert.equal(cli("source", "open", fixture).state, "indexed");

  cli("tab", "add", "graph");
  cli("view", "bind", "/Drive/value", "--as", "discrete", "--set", "style=samples");
  cli("view", "bind", "/Drive/value", "--as", "left");
  cli("view", "bind", "NT:/raw", "--as", "right");
  cli("view", "bind", "/Scheduler", "--as", "discrete", "--set", "style=commandsV3");
  cli("time", "range", "0", "4");
  for (const key of ["/Drive/value", "NT:/raw"]) {
    assert.equal(cli("data", "series", key, "--from", "0", "--to", "4").total, 2);
    const samples = cli("data", "series", key, "--from", "0", "--to", "4", "--sampling", "samples");
    assert.deepEqual(
      samples.items.map((item) => item.sampleSec),
      [10, 11, 12, 13, 14],
    );
    assert.deepEqual(
      samples.items.map((item) => item.valueChangedSec),
      [10, 10, 10, 13, 13],
    );
    assert.deepEqual(
      samples.items.map((item) => item.value),
      [4, 4, 4, 7, 7],
    );
  }
  const graph = cli("view", "read", "--at", "2").data;
  const marker = graph.discreteFields.find((item) => item.type === "samples");
  assert.equal(marker.sampleSec, 12);
  assert.equal(marker.valueChangedSec, 10);
  assert.equal(marker.value, "4");
  assert.equal(graph.commands.length, 2);
  const parentCommand = graph.commands.find((command) => command.name === "Parent");
  const childCommand = graph.commands.find((command) => command.name === "Child");
  assert.deepEqual(parentCommand.range, [11, 14]);
  assert.deepEqual(childCommand.range, [12, 13]);
  assert.equal(childCommand.parentId, parentCommand.id);
  assert.deepEqual(childCommand.requirements, ["Drive"]);

  const expectedSamples = [
    [10, 4],
    [11, 4],
    [12, 4],
    [13, 7],
    [14, 7],
  ];
  const exportedLog = path.join(directory, "wpilog.wpilog");
  for (const format of ["csv-table", "csv-list", "wpilog", "mcap"]) {
    const output = path.join(directory, format + (format.startsWith("csv") ? ".csv" : "." + format));
    cli("data", "export", output, "--format", format, "--sampling", "samples", "--prefix", "/Drive");
    const bytes = fs.readFileSync(output);
    if (format === "csv-table") {
      const rows = bytes.toString("utf8").trim().split("\n").slice(1);
      assert.deepEqual(
        rows.map((row) => row.split(",").map(Number)),
        expectedSamples,
      );
    } else if (format === "csv-list") {
      const rows = bytes.toString("utf8").trim().split("\n").slice(1);
      assert.deepEqual(
        rows.map((row) => {
          const [time, key, value] = row.split(",");
          assert.equal(key, "/Drive/value");
          return [Number(time), Number(value)];
        }),
        expectedSamples,
      );
    } else if (format === "mcap") {
      assertMcapNumberSamples(bytes, "/Drive/value", expectedSamples);
    } else {
      assert.deepEqual(bytes.subarray(0, 6), Buffer.from("WPILOG"));
    }
  }

  cli("tab", "add", "statistics");
  cli("view", "bind", "/Drive/value", "--as", "independent", "--set", "sampling=samples");
  const statistics = cli("view", "read").data.fields[0];
  assert.equal(statistics.sampling, "samples");
  assert.equal(statistics.stats.count, 5);
  assert.equal(statistics.stats.mean, 5.2);
  const weighted = cli("view", "bind", "/Drive/value", "--as", "independent", "--set", "sampling=time");
  assert.equal(weighted.bindings[1].options.sampling, "time");
  const weightedField = cli("view", "read").data.fields.find((field) => field.sampling === "time");
  assert.equal(weightedField.stats.duration, 4);
  assert.equal(weightedField.stats.mean, 4.75);

  for (const type of ["field2d", "field3d"]) {
    cli("tab", "add", type);
    cli("view", "bind", "/Camera/one", "--as", "camera");
    const settings = type === "field3d" ? ["--set", "fov=80", "--set", "aspectRatio=16x9"] : [];
    const second = cli("view", "bind", "/Camera/two", "--as", "camera", ...settings);
    const parent = second.bindings.find((item) => item.key === "/Camera/one").id;
    const vision = cli("view", "bind", "/Vision/target", "--as", "vision", "--parent", parent);
    assert.equal(vision.bindings.filter((item) => item.role === "camera").length, 2);
    assert.equal(
      vision.bindings.find((item) => item.role === "vision").parent,
      vision.bindings.find((item) => item.key === "/Camera/one").id,
    );
    cli("time", "seek", "2");
    const frame = cli("view", "read");
    assert.equal(frame.ready, true);
    const cameras = frame.data.objects.filter((item) => item.type === "camera");
    assert.equal(cameras.length, 2);
    assert.ok(cameras.some((item) => item.visionTargets.length === 1));
    if (type === "field3d") {
      const camera = cameras.find((item) => item.name === "two");
      assert.equal(camera.fov, 80);
      assert.equal(camera.aspectRatio, 16 / 9);
      // A rendered frame establishes the native menu index order.
      await delay(200);
      const custom = cli("view", "options").cameras.custom;
      assert.deepEqual(custom, [
        { name: "one", index: 0 },
        { name: "two", index: 1 },
      ]);
      assert.equal(cli("view", "set", "--set", "camera=1").settings.camera, 1);
    }
  }
  const screenshot = cli("screenshot", path.join(directory, "3d.png"));
  assert.ok(screenshot.width > 0 && screenshot.height > 0);
  // Exercise the remaining original tab types on the synthetic log as well as the new views.
  const activeField3d = cli("view", "show").tab;
  const originalViews = cli("tab", "types").filter((item) => item.creatable);
  const existing = new Set(cli("tab", "list").map((item) => item.type));
  for (const { type } of originalViews) {
    if (existing.has(type)) continue;
    cli("tab", "add", type);
    assert.equal(cli("view", "show").type, type);
    assert.equal(cli("view", "options").type, type);
    assert.equal(cli("view", "read").type, type);
  }
  cli("tab", "select", activeField3d);
  const layoutFile = path.join(directory, "layout.json");
  cli("layout", "save", layoutFile);
  const saved = JSON.parse(fs.readFileSync(layoutFile, "utf8"));
  assert.equal(saved.version, "27.0.0-beta-2");
  assert.ok(saved.hubs[0].state.tabs.tabs.some((tab) => tab.type === 2 && tab.renderer.zoom === 1));
  const restored = cli("layout", "load", layoutFile);
  assert.equal(restored.loaded, true);
  const after = cli("view", "show");
  assert.equal(after.type, "field3d");
  assert.equal(after.settings.camera, 1);
  assert.equal(after.bindings.filter((item) => item.role === "camera").length, 2);
  // Reopen the actual exported log, which does not contain the AdvantageKit clock.
  // Five samples must survive as recorded entries, not be reconstructed from a clock.
  assert.equal(cli("source", "open", exportedLog).state, "indexed");
  cli("tab", "add", "table");
  cli("view", "bind", "/Drive/value", "--as", "column");
  await delay(250);
  const roundTrip = cli(
    "data",
    "series",
    "/Drive/value",
    "--from",
    "0",
    "--to",
    "4",
    "--sampling",
    "samples",
  );
  assert.deepEqual(
    roundTrip.items.map((item) => [item.sampleSec, item.value]),
    expectedSamples,
  );
  assert.equal(cli("data", "series", "/Drive/value", "--from", "0", "--to", "4").total, 2);

  // App status with a managed session must not identify our explicit external port as owned.
  assert.equal(cli("doctor").managed, false);
});
