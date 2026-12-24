import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

// The descriptor and five snapshots were generated using standard protoc from the
// WPILib 2027 Beta1 schema at tag v2027.1-1.0-beta:
// https://github.com/wpilibsuite/allwpilib/blob/v2027.1-1.0-beta/commandsv3/src/main/proto/protobuf_commands.proto
// Only synthetic commands Parent (11–14 s) and Child (12–13 s) appear; both require Drive.
const schedulerDescriptor = [
  "Chdwcm90b2J1Zl9jb21tYW5kcy5wcm90bxIJd3BpLnByb3RvIicKEVByb3RvYnVmTWVjaGFuaXNtEhIKBG5hbWUYASABKAlS",
  "BG5hbWUigAMKD1Byb3RvYnVmQ29tbWFuZBIOCgJpZBgBIAEoDVICaWQSIAoJcGFyZW50X2lkGAIgASgNSABSCHBhcmVudElk",
  "iAEBEhIKBG5hbWUYAyABKAlSBG5hbWUSGgoIcHJpb3JpdHkYBCABKAVSCHByaW9yaXR5EkAKDHJlcXVpcmVtZW50cxgFIAMo",
  "CzIcLndwaS5wcm90by5Qcm90b2J1Zk1lY2hhbmlzbVIMcmVxdWlyZW1lbnRzEiUKDGxhc3RfdGltZV9tcxgGIAEoAUgBUgps",
  "YXN0VGltZU1ziAEBEicKDXRvdGFsX3RpbWVfbXMYByABKAFIAlILdG90YWxUaW1lTXOIAQESMQoSaXNfZGVmYXVsdF9jb21t",
  "YW5kGAggASgISANSEGlzRGVmYXVsdENvbW1hbmSIAQFCDAoKX3BhcmVudF9pZEIPCg1fbGFzdF90aW1lX21zQhAKDl90b3Rh",
  "bF90aW1lX21zQhUKE19pc19kZWZhdWx0X2NvbW1hbmQiwQEKEVByb3RvYnVmU2NoZWR1bGVyEkMKD3F1ZXVlZF9jb21tYW5k",
  "cxgBIAMoCzIaLndwaS5wcm90by5Qcm90b2J1ZkNvbW1hbmRSDnF1ZXVlZENvbW1hbmRzEkUKEHJ1bm5pbmdfY29tbWFuZHMY",
  "AiADKAsyGi53cGkucHJvdG8uUHJvdG9idWZDb21tYW5kUg9ydW5uaW5nQ29tbWFuZHMSIAoMbGFzdF90aW1lX21zGAMgASgB",
  "UgpsYXN0VGltZU1zQhsKGW9yZy53cGlsaWIuY29tbWFuZDMucHJvdG9iBnByb3RvMw==",
].join("");
const schedulerSamples = [
  "",
  "EhMIARoGUGFyZW50KgcKBURyaXZl",
  "EhMIARoGUGFyZW50KgcKBURyaXZlEhQIAhABGgVDaGlsZCoHCgVEcml2ZQ==",
  "EhMIARoGUGFyZW50KgcKBURyaXZl",
  "",
];

export async function createBeta2Fixture(bundles, output) {
  const file = (name) => pathToFileURL(path.join(bundles, name)).href;
  const { Log } = await import(file("chunk/Log.js"));
  const log = new Log();
  const encoder = new TextEncoder();
  for (const [type, schema] of [
    ["Translation3d", "double x;double y;double z"],
    ["Quaternion", "double w;double x;double y;double z"],
    ["Rotation3d", "Quaternion q"],
    ["Pose3d", "Translation3d translation;Rotation3d rotation"],
  ]) {
    const key = "/.schema/struct:" + type;
    log.putRaw(key, 10, encoder.encode(schema));
    log.setWpilibType(key, "structschema");
  }
  function putStruct(key, type, time, values) {
    const bytes = new Uint8Array(values.length * 8);
    const view = new DataView(bytes.buffer);
    values.forEach((value, i) => view.setFloat64(i * 8, value, true));
    log.putStruct(key, time, bytes, type, false);
    log.setWpilibType(key, "struct:" + type);
  }

  const schemaKey = "/.schema/proto:protobuf_commands.proto";
  log.putProto(schemaKey, 10, Buffer.from(schedulerDescriptor, "base64"), "FileDescriptorProto");
  log.setWpilibType(schemaKey, "proto:FileDescriptorProto");
  for (let time = 10; time <= 14; time++) {
    log.putNumber("/Timestamp", time, time * 1e6);
    if (time === 10 || time === 13) log.putNumber("/Drive/value", time, time === 10 ? 4 : 7);
    log.putNumber("NT:/raw", time, time < 13 ? 4 : 7);
    putStruct("/Camera/one", "Pose3d", time, [1, 2, 0.5, 1, 0, 0, 0]);
    putStruct("/Camera/two", "Pose3d", time, [2, 3, 0.5, 1, 0, 0, 0]);
    putStruct("/Vision/target", "Translation3d", time, [3, 3, 1]);
    log.putProto(
      "/Scheduler",
      time,
      Buffer.from(schedulerSamples[time - 10], "base64"),
      "wpi.proto.ProtobufScheduler",
    );
    log.setWpilibType("/Scheduler", "proto:wpi.proto.ProtobufScheduler");
  }
  assert.equal(log.getV3Commands("/Scheduler", 10, 14).length, 2, "Fixture scheduler must decode");

  const oldSelf = globalThis.self;
  let bytes;
  try {
    globalThis.self = {
      postMessage(message) {
        if ("payload" in message) bytes = message.payload;
      },
    };
    await import(file("exportWorker.js") + "?headlessFixture");
    await self.onmessage({
      data: {
        id: 1,
        payload: {
          options: {
            format: "wpilog",
            samplingMode: "samples",
            samplingPeriod: 20,
            prefixes: "",
            includeGenerated: false,
          },
          log: log.toSerialized(),
        },
      },
    });
  } finally {
    if (oldSelf === undefined) delete globalThis.self;
    else globalThis.self = oldSelf;
  }
  assert.ok(bytes);
  fs.writeFileSync(output, bytes);
}
