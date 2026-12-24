import assert from "node:assert/strict";

// The released native worker writes uncompressed MCAP chunks. Inspect only the
// records needed to verify this synthetic numeric fixture; this is not a log reader.
// Record encodings: https://mcap.dev/spec
export function assertMcapNumberSamples(bytes, key, expected) {
  const magic = Buffer.from("894d434150300d0a", "hex");
  assert.deepEqual(bytes.subarray(0, magic.length), magic);
  assert.deepEqual(bytes.subarray(-magic.length), magic);

  const channels = new Map();
  const samples = [];
  const channel = 0x04;
  const message = 0x05;
  const chunk = 0x06;
  const dataEnd = 0x0f;

  function inspect(records) {
    for (let offset = 0; offset < records.length; ) {
      const opcode = records.readUInt8(offset);
      const length = Number(records.readBigUInt64LE(offset + 1));
      const start = offset + 9; // opcode and record body length
      const end = start + length;
      assert.ok(Number.isSafeInteger(length) && end <= records.length);
      const body = records.subarray(start, end);
      offset = end;

      if (opcode === channel) {
        const topicLength = body.readUInt32LE(4); // channel ID and schema ID precede topic
        channels.set(body.readUInt16LE(0), body.toString("utf8", 8, 8 + topicLength));
      } else if (opcode === message && channels.get(body.readUInt16LE(0)) === key) {
        // ID (2 bytes), sequence (4), log time (8), publish time (8), then JSON.
        const time = Number(body.readBigUInt64LE(6)) / 1e9;
        samples.push([time, JSON.parse(body.toString("utf8", 22)).value]);
      } else if (opcode === chunk) {
        assert.equal(body.readUInt32LE(28), 0, "Expected an uncompressed fixture chunk");
        const recordLength = Number(body.readBigUInt64LE(32));
        assert.equal(recordLength, body.length - 40);
        inspect(body.subarray(40));
      } else if (opcode === dataEnd) {
        break;
      }
    }
  }

  inspect(bytes.subarray(magic.length, -magic.length));
  assert.deepEqual(samples, expected);
}
