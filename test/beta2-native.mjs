import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { data } from "../dist/advantagescope/data.js";
import { assertMcapNumberSamples } from "./beta2-export.mjs";

// Point to bundles extracted from the official Beta 2 app.asar.
// This exercises the shipped log model and export worker, not Electron/CDP.
test("native Beta 2 sample timestamps and exports", async (t) => {
  const bundles = process.env.ASCOPE_NATIVE_BUNDLES;
  assert.ok(bundles, "Set ASCOPE_NATIVE_BUNDLES to the extracted Beta 2 bundles directory");
  const file = (name) => pathToFileURL(path.join(bundles, name)).href;
  const { Log } = await import(file("chunk/Log.js"));
  const log = new Log();
  for (let time = 10; time <= 14; time++) {
    log.putNumber("/Timestamp", time, time * 1e6);
    if (time === 10 || time === 13) log.putNumber("/Drive/value", time, time === 10 ? 4 : 7);
    log.putNumber("NT:/raw", time, time < 13 ? 4 : 7);
    if (time === 12) log.putNumber("/Late/value", time, 9);
  }
  globalThis.window = {
    log,
    selection: { getCurrentLiveTime: () => null },
    getLoadingFields: () => new Set(),
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.self;
  });

  for (const key of ["/Drive/value", "NT:/raw"]) {
    const read = (sampling) =>
      data({ command: "data series", words: [key], opts: { from: 0, to: 4, sampling }, timeout: 100 });
    assert.equal((await read("changes")).total, 2);
    const result = await read("samples");
    assert.deepEqual(
      result.items.map((item) => item.sampleSec),
      [10, 11, 12, 13, 14],
    );
    assert.deepEqual(
      result.items.map((item) => item.value),
      [4, 4, 4, 7, 7],
    );
    assert.deepEqual(
      result.items.map((item) => item.valueChangedSec),
      [10, 10, 10, 13, 13],
    );
  }

  const late = await data({
    command: "data series",
    words: ["/Late/value"],
    opts: { from: 0, to: 4, sampling: "samples" },
    timeout: 100,
  });
  assert.deepEqual(
    late.items.map((item) => [item.sampleSec, item.value]),
    [
      [12, 9],
      [13, 9],
      [14, 9],
    ],
  );

  for (const format of ["csv-table", "csv-list", "wpilog", "mcap"]) {
    let output;
    globalThis.self = {
      postMessage(message) {
        if ("payload" in message) output = message.payload;
      },
    };
    await import(file("exportWorker.js") + "?" + format);
    await self.onmessage({
      data: {
        id: 1,
        payload: {
          options: {
            format,
            samplingMode: "samples",
            samplingPeriod: 20,
            prefixes: "",
            includeGenerated: false,
          },
          log: log.toSerialized(),
        },
      },
    });
    assert.ok(output, format);
    if (format === "csv-table") {
      assert.equal(output.trim().split("\n").length, 6);
      assert.match(output, /^11,4,.*11000000$/m);
    } else if (format === "csv-list") {
      assert.match(output, /11,\/Drive\/value,4/);
      assert.match(output, /12,NT:\/raw,4/);
    } else if (format === "mcap") {
      assertMcapNumberSamples(Buffer.from(output), "/Drive/value", [
        [10, 4],
        [11, 4],
        [12, 4],
        [13, 7],
        [14, 7],
      ]);
      assertMcapNumberSamples(Buffer.from(output), "NT:/raw", [
        [10, 4],
        [11, 4],
        [12, 4],
        [13, 7],
        [14, 7],
      ]);
    } else {
      assert.deepEqual(Buffer.from(output).subarray(0, 6), Buffer.from("WPILOG"));
    }
  }
});
