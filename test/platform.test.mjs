import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { discover, identity, launchArgs, matchesLaunch, stateRoot } from "../dist/session/platform.js";
import { hubTargets } from "../dist/cdp/discovery.js";
import { hub } from "../dist/advantagescope/hub.js";

test("use platform-specific state directories and preserve existing sessions", () => {
  const home = os.tmpdir();
  const base = path.join(home, "user state");
  assert.equal(stateRoot(home, {}, "darwin"), path.join(home, "Library", "Application Support", "ascope"));
  assert.equal(stateRoot(home, { LOCALAPPDATA: base }, "win32"), path.join(base, "ascope"));
  assert.equal(stateRoot(home, { XDG_STATE_HOME: base }, "linux"), path.join(base, "ascope"));
  assert.equal(stateRoot(home, {}, "linux"), path.join(home, ".local", "state", "ascope"));
});

for (const [platform, name] of [
  ["darwin", "AdvantageScope (WPILib).app"],
  ["win32", "AdvantageScope (WPILib).exe"],
  ["win32", "AdvantageScope.exe"],
  ["linux", "advantagescope-wpilib"],
  ["linux", "advantagescope"],
]) {
  test("discover a complete installation of " + name, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ascope app-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const input = path.join(dir, name);
    const bundle = platform === "darwin";
    const exe = bundle ? path.join(input, "Contents", "MacOS", "AdvantageScope") : input;
    const resources = bundle ? path.join(input, "Contents", "Resources") : path.join(dir, "resources");
    fs.mkdirSync(path.dirname(exe), { recursive: true });
    fs.writeFileSync(exe, "", { mode: 0o755 });
    assert.throws(() => discover(input, platform), { code: "APP_PATH" });
    fs.mkdirSync(resources);
    fs.writeFileSync(path.join(resources, "app.asar"), "");
    assert.equal(discover(input, platform), fs.realpathSync(exe));
    assert.equal(discover(undefined, platform, [dir]), fs.realpathSync(exe));
    assert.equal(discover(exe, platform), fs.realpathSync(exe));
    if (platform === "linux") {
      const other = path.join(dir, name === "advantagescope" ? "advantagescope-wpilib" : "advantagescope");
      fs.copyFileSync(exe, other);
      assert.throws(() => discover(undefined, platform, [dir]), /Multiple installations/);
    }
  });
}

test("match local packaged Hub URLs and reject unrelated pages", () => {
  const target = { type: "page", id: "F0", webSocketDebuggerUrl: "ws://127.0.0.1:9000/devtools/page/F0" };
  const pages = [
    "file:///C:/Program%20Files/AdvantageScope/resources/app.asar/www/hub.html",
    "file:///opt/AdvantageScope/resources/app.asar/www/hub.html",
    "file:///home/user/wpilib/2027/advantagescope/resources/app.asar/www/hub.html",
  ];
  const rejected = [
    "file://server/AdvantageScope/resources/app.asar/www/hub.html",
    "file:///tmp/hub.html",
    pages[0] + "?other",
    pages[1].replace("hub.html", "betaWelcome.html"),
  ];
  const targets = [...pages, ...rejected].map((url) => ({ ...target, url }));
  assert.deepEqual(
    hubTargets(targets, 9000).map((p) => p.url),
    pages,
  );
});

test("identify the same process across calls with spaces in profile path", async (t) => {
  const profile = path.join(os.tmpdir(), "ascope test 中文");
  const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)", "--", ...launchArgs(profile)], {
    stdio: "ignore",
  });
  t.after(() => child.kill());
  await once(child, "spawn");
  const current = identity(child.pid);
  assert.ok(current.includes(profile));
  if (process.platform === "darwin") {
    const locale = process.env.LC_ALL;
    t.after(() => {
      if (locale === undefined) delete process.env.LC_ALL;
      else process.env.LC_ALL = locale;
    });
    process.env.LC_ALL = "C";
  }
  assert.equal(identity(child.pid), current);
  const exe = "C:\\Program Files\\AdvantageScope\\AdvantageScope.exe";
  const line =
    '123 "' +
    exe +
    '" "--user-data-dir=' +
    profile +
    '" --remote-debugging-address=127.0.0.1 --remote-debugging-port=0';
  assert.ok(matchesLaunch(line, exe, profile, "win32"));
  assert.ok(!matchesLaunch(line, exe, profile + "2", "win32"));
});

test("source open matches a Windows log filename in the Hub", async (t) => {
  t.after(() => {
    delete global.window;
    delete global.document;
  });
  global.document = { title: "中文 match.wpilog — AdvantageScope" };
  global.window = {
    platform: "win32",
    sidebar: { getFilenames: () => ["中文 match.wpilog"] },
    messagePort: {
      onmessage() {
        global.window.log = {
          getFieldCount: () => 1,
          getFieldKeys: () => ["key"],
          getTimestampRange: () => [0, 1],
        };
      },
    },
    selection: { getCurrentLiveTime: () => null, pause() {}, goIdle() {} },
    getLoadingFields: () => new Set(),
  };
  const { changeSource } = await import("../dist/advantagescope/source.js");
  const request = { command: "source open", words: ["C:\\logs\\中文 match.wpilog"], opts: {}, timeout: 25 };
  const native = { historicalSources: [], isExporting: false };
  const { count, filenames } = changeSource(request, native);
  assert.equal(count, 1);
  assert.deepEqual(filenames, ["中文 match.wpilog"]);
  global.window.preferences = {};
  native.historicalSources.push({ source: { status: 4, getLoadingFields: () => new Set() } });
  const data = await hub({ ...request, command: "source status" }, native);
  assert.deepEqual(data.files, ["中文 match.wpilog"]);
  assert.equal(data.state, "indexed");
});
