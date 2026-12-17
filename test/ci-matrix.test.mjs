import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

function jobs(event, files, advisory = false) {
  const output = execFileSync(
    process.execPath,
    [fileURLToPath(new URL("../scripts/ci-matrix.mjs", import.meta.url))],
    {
      env: { ...process.env, GITHUB_EVENT_NAME: event, ADVISORY_MACOS: String(advisory) },
      input: files.map((file) => file + "\0").join(""),
      encoding: "utf8",
    },
  );
  assert.match(output, /^jobs=\[.*\]\n$/);
  return JSON.parse(output.slice("jobs=".length)).map(({ os, node }) => `${os}/${node}`);
}

const linux = ["ubuntu-latest/22.15.0", "ubuntu-latest/24.x"];
const windows = "windows-latest/24.x";
const mac = "macos-latest/22.15.0";

test("documentation PRs run both Linux versions without requesting macOS", () => {
  const docs = ["README.md", "PUBLISHING.md", "docs/guidance/publishing.md", "specs/new task/spec.md"];
  assert.deepEqual(jobs("pull_request", docs), linux);
  assert.deepEqual(jobs("pull_request", docs, true), []);
});

test("other PRs keep Windows required and macOS in a separate run", () => {
  for (const files of [
    ["docs/notes.md", "src/cli.ts"],
    ["skills/ascope/SKILL.md"],
    [".github/workflows/ci.yml"],
    ["docs/build.js"],
    ["new\npath.md/file"],
    [],
  ]) {
    assert.deepEqual(jobs("pull_request", files), [...linux, windows]);
    assert.deepEqual(jobs("pull_request", files, true), [mac]);
  }
});

test("main, manual CI and release verification always run all platforms", () => {
  for (const event of ["push", "workflow_dispatch", "workflow_call"]) {
    assert.deepEqual(jobs(event, ["README.md"]), [...linux, windows, mac]);
  }
});
