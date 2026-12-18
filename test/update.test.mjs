import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { compatibility, latest, tarball } from "../dist/update/registry.js";
import { due } from "../dist/update/update.js";
import { manifest, root } from "../dist/update/state.js";
import { version } from "../dist/advantagescope/protocol.js";
import { stateRoot } from "../dist/session/platform.js";

const pkg = manifest();
const newer = { ...pkg, version: "1.10.0" };

test("stable, compatible updates only and explicit release contract", () => {
  assert.equal(pkg.ascope.advantageScope, version);
  assert.equal(compatibility(newer, "1.9.9"), "available");
  assert.equal(compatibility(newer, "1.10.0"), "current");
  assert.equal(compatibility(newer, "2.0.0"), "current");
  assert.equal(compatibility(newer, "1.9.9-beta.1"), "incompatible");
  assert.equal(compatibility(newer, "1.9.9", "22.14.0"), "incompatible");
  for (const value of ["latest", "01.1.0", "2.0.0-rc.1", "2.0.0;echo", ""]) {
    assert.throws(() => compatibility({ ...newer, version: value }, "1.0.0"), { code: "INVALID_RELEASE" });
  }
  for (const ascope of [undefined, { ...pkg.ascope, protocol: 2 }, { ...pkg.ascope, advantageScope: "old" }])
    assert.equal(compatibility({ ...newer, ascope }, "1.0.0"), "incompatible");
});

test("cache expiry and retry delay are per installed version", () => {
  const version = "1.0.0";
  const config = { enabled: true, checked: 0, version };
  assert.equal(due(config, version, 6 * 3600000 - 1), false);
  assert.equal(due(config, version, 6 * 3600000), true);
  assert.equal(due(config, "1.1.0", 1), true);
  assert.equal(due({ ...config, failed: true }, version, 900000 - 1), false);
  assert.equal(due({ ...config, failed: true }, version, 900000), true);
  assert.equal(due({ ...config, enabled: false }, version, 6 * 3600000), false);
});

test("registry refuses redirects, malformed metadata, wrong integrity and timeouts", async (t) => {
  const original = global.fetch;
  t.after(() => (global.fetch = original));
  const dist = { tarball: "https://example.org/untrusted", integrity: "sha512-invalid" };
  let calls = 0;
  global.fetch = async (_, opts) => {
    calls++;
    assert.equal(opts.redirect, "error");
    return new Response("not valid");
  };
  await assert.rejects(tarball({ ...newer, dist }, 500), { code: "INVALID_RELEASE" });
  assert.equal(calls, 0);
  dist.tarball = "https://registry.npmjs.org/ascope/-/ascope-1.10.0.tgz";
  await assert.rejects(tarball({ ...newer, dist }, 500), { code: "INTEGRITY" });
  await assert.rejects(latest(500), { code: "INVALID_RELEASE" });
  await assert.rejects(latest(0), { code: "TIMEOUT" });
  global.fetch = (_, { signal }) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 5000);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    });
  await assert.rejects(latest(10), { code: "TIMEOUT" });
});

const windows = process.platform === "win32";

// Real npm in an isolated home. Only the registry responses in the CLI are substituted.
function sandbox(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ascope updates ")));
  t.after(() => fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 }));
  const prefix = path.join(home, "global");
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^npm_|^ascope_|^CI$/i.test(key)),
  );
  Object.assign(env, {
    HOME: home,
    USERPROFILE: home,
    LOCALAPPDATA: home,
    XDG_STATE_HOME: home,
    npm_config_prefix: prefix,
    npm_config_cache: path.join(home, "cache"),
    npm_config_update_notifier: "false",
  });
  const npm =
    process.env.npm_execpath ||
    path.resolve(
      path.dirname(process.execPath),
      windows ? "node_modules/npm/bin/npm-cli.js" : "../lib/node_modules/npm/bin/npm-cli.js",
    );
  const project = path.join(home, "project");
  const skill = path.join(home, ".agents/skills/ascope");
  const local = path.join(project, ".agents/skills/ascope/SKILL.md");
  fs.mkdirSync(path.dirname(local), { recursive: true });
  fs.writeFileSync(local, "project custom");
  const fixture = path.join(home, "fixture");
  fs.mkdirSync(fixture);
  fs.cpSync(path.join(root, "dist"), path.join(fixture, "dist"), { recursive: true });
  fs.cpSync(path.join(root, "skills"), path.join(fixture, "skills"), { recursive: true });
  function runNpm(...args) {
    const proc = spawnSync(
      process.execPath,
      [npm, ...args, "--offline", "--ignore-scripts", "--no-fund", "--no-audit"],
      { cwd: fixture, env, encoding: "utf8" },
    );
    assert.equal(proc.status, 0, proc.stderr);
  }
  function pack(version) {
    const release = { ...pkg, version };
    fs.writeFileSync(path.join(fixture, "package.json"), JSON.stringify(release));
    fs.writeFileSync(path.join(fixture, "skills/ascope/SKILL.md"), "skill " + version);
    runNpm("pack", "--pack-destination", home);
    return path.join(home, "ascope-" + version + ".tgz");
  }
  const first = pack("0.1.0");
  const next = pack("0.2.0");
  runNpm("install", "-g", "--prefix", prefix, first);
  const entry = path.join(prefix, windows ? "" : "lib", "node_modules/ascope/dist/cli.js");
  const mock = path.join(home, "mock.mjs");
  const hits = path.join(home, "hits");
  const metadata = path.join(home, "metadata");
  const dist = {
    tarball: "https://registry.npmjs.org/ascope/-/ascope-0.2.0.tgz",
    integrity: "sha512-" + createHash("sha512").update(fs.readFileSync(next)).digest("base64"),
  };
  function serve(release = {}) {
    fs.writeFileSync(metadata, JSON.stringify({ ...pkg, version: "0.2.0", dist, ...release }));
  }
  serve();
  fs.writeFileSync(
    mock,
    `
    import fs from "node:fs";
    if (process.env.FAIL_SKILL_RENAME) {
      const rename = fs.renameSync;
      fs.renameSync = (from, to) => {
        if (to === ${JSON.stringify(skill)} && from.endsWith("new")) throw new Error("simulated rename failure");
        return rename(from, to);
      };
    }
    globalThis.fetch = async (url) => {
      fs.appendFileSync(${JSON.stringify(hits)},url+"\\n");
      if (process.env.FAIL_NETWORK) throw new Error("offline");
      if (url === "https://registry.npmjs.org/ascope/latest") return new Response(fs.readFileSync(${JSON.stringify(metadata)}));
      if (url === ${JSON.stringify(dist.tarball)}) return new Response(fs.readFileSync(${JSON.stringify(next)}));
      throw new Error("unexpected URL");
    };
  `,
  );
  const app = path.join(
    home,
    windows
      ? "AdvantageScope.exe"
      : process.platform === "darwin"
        ? "MacOS/AdvantageScope"
        : "advantagescope",
  );
  const resources = path.join(home, process.platform === "darwin" ? "Resources" : "resources");
  fs.mkdirSync(path.dirname(app), { recursive: true });
  fs.mkdirSync(resources);
  fs.writeFileSync(app, "", { mode: 0o755 });
  fs.writeFileSync(path.join(resources, "app.asar"), "");
  function run(args, overrides = {}, code = 0, cli = entry) {
    const proc = spawnSync(
      process.execPath,
      ["--import", pathToFileURL(mock).href, cli, ...args.split(" "), "--json"],
      { cwd: project, env: { ...env, ASCOPE_APP: app, ...overrides }, encoding: "utf8", timeout: 30000 },
    );
    assert.equal(proc.stderr, "", String(proc.error || proc.stderr));
    assert.equal(proc.status, code, proc.stdout);
    const output = JSON.parse(proc.stdout);
    assert.equal(output.ok, code === 0);
    assert.equal(fs.readFileSync(local, "utf8"), "project custom");
    return output.data ?? output.error;
  }
  const count = () => (fs.existsSync(hits) ? fs.readFileSync(hits, "utf8").trim().split("\n").length : 0);
  return { home, run, serve, skill, entry, count, fixture, state: stateRoot(home, env) };
}

test("real global upgrade, managed skill, check-only and missing skill", (t) => {
  const { run, skill, count, state } = sandbox(t);
  assert.equal(run("--version"), "0.1.0");
  assert.equal(run("skill install").installed, true);
  assert.equal(run("update --check").status, "available");
  assert.equal(run("--version"), "0.1.0");
  assert.equal(count(), 1);
  const result = run("update");
  assert.equal(result.status, "updated");
  assert.equal(result.skill, "updated");
  assert.equal(result.enabled, false);
  assert.equal(run("--version"), "0.2.0");
  assert.equal(fs.readFileSync(path.join(skill, "SKILL.md"), "utf8"), "skill 0.2.0");
  assert.equal(run("update").skill, "current");
  const receipt = path.join(state, "skill.json");
  const managed = fs.readFileSync(receipt, "utf8");
  fs.writeFileSync(receipt, JSON.stringify({ ...JSON.parse(managed), owner: "other" }));
  assert.equal(run("update").skill, "unmanaged");
  fs.writeFileSync(receipt, managed);
  fs.unlinkSync(path.join(skill, "references/data.md"));
  assert.equal(run("update").skill, "modified");
  fs.rmSync(skill, { recursive: true });
  assert.equal(run("update").skill, "missing");
  assert.ok(!fs.existsSync(skill));
});

test("doctor auto updates once, preserves local modifications and honors pauses", (t) => {
  const { run, skill, serve, count, state } = sandbox(t);
  run("skill install --user");
  fs.writeFileSync(path.join(skill, "local.md"), "custom");
  serve({ version: "0.1.0" });
  assert.equal(run("update --enable").enabled, true);
  const settings = path.join(
    state,
    fs.readdirSync(state).find((name) => name.startsWith("updates-")),
  );
  serve();
  assert.equal(run("doctor").update.status, "cached");
  const expire = () => fs.writeFileSync(settings, JSON.stringify({ enabled: true }));
  expire();
  for (const env of [
    { CI: "true" },
    { ASCOPE_AUTO_UPDATE: "0" },
    { ASCOPE_OFFLINE: "1" },
    { npm_config_offline: "true" },
  ])
    assert.equal(run("doctor", env).update, undefined);
  run("tab types");
  run("--version");
  run("doctor --help");
  assert.equal(run("doctor --timeout 1000").update, undefined);
  assert.equal(run("doctor --port 0", {}, 2).code, "USAGE");
  assert.equal(count(), 1);
  const session = path.join(state, "sessions/live");
  fs.mkdirSync(session, { recursive: true });
  const owner = path.join(session, "owner.json");
  fs.writeFileSync(owner, JSON.stringify({ pid: process.pid }));
  assert.equal(run("doctor").update.status, "deferred");
  assert.equal(run("update", {}, 5).code, "BUSY");
  const exited = spawnSync(process.execPath, ["-e", ""]);
  assert.equal(exited.status, 0);
  fs.writeFileSync(owner, JSON.stringify({ pid: exited.pid }));
  assert.equal(run("doctor", { FAIL_NETWORK: "true" }).update.status, "failed");
  assert.equal(run("doctor").update.status, "backoff");
  expire();
  const result = run("doctor").update;
  assert.equal(result.status, "updated", JSON.stringify(result));
  assert.equal(result.skill, "modified");
  assert.equal(JSON.parse(fs.readFileSync(owner, "utf8")).pid, exited.pid);
  assert.equal(run("--version"), "0.2.0");
  assert.equal(fs.readFileSync(path.join(skill, "SKILL.md"), "utf8"), "skill 0.1.0");
  assert.equal(fs.readFileSync(path.join(skill, "local.md"), "utf8"), "custom");
  fs.unlinkSync(path.join(skill, "local.md"));
  assert.equal(run("update").skill, "updated");
  assert.equal(run("update --disable").enabled, false);
  const before = count();
  assert.equal(run("doctor").update, undefined);
  assert.equal(count(), before);
});

test("reject wrong prefix, source and local installations, bad tarball and concurrent writers", (t) => {
  const { home, run, serve, skill, fixture, state, count } = sandbox(t);
  assert.equal(run("update", { npm_config_prefix: home }, 4).code, "UNSUPPORTED");
  assert.equal(run("update --enable", {}, 4, path.join(fixture, "dist/cli.js")).code, "UNSUPPORTED");
  for (const dir of ["local", "_npx/cache"]) {
    const dest = path.join(home, dir, "node_modules/ascope");
    fs.cpSync(fixture, dest, { recursive: true });
    assert.equal(run("update --enable", {}, 4, path.join(dest, "dist/cli.js")).code, "UNSUPPORTED");
  }
  fs.writeFileSync(path.join(state, "replace.lock"), String(process.pid));
  assert.equal(run("doctor", {}, 5).code, "BUSY");
  fs.unlinkSync(path.join(state, "replace.lock"));
  fs.writeFileSync(path.join(state, "update.lock"), String(process.pid));
  assert.equal(run("update", {}, 5).code, "BUSY");
  fs.unlinkSync(path.join(state, "update.lock"));
  assert.equal(count(), 0);
  serve({
    dist: { integrity: "sha512-wrong", tarball: "https://registry.npmjs.org/ascope/-/ascope-0.2.0.tgz" },
  });
  assert.equal(run("update", {}, 7).code, "INTEGRITY");
  assert.equal(run("--version"), "0.1.0");
  fs.writeFileSync(path.join(state, "session-busy.lock"), String(process.pid));
  assert.equal(run("update", {}, 5).code, "BUSY");
  fs.unlinkSync(path.join(state, "session-busy.lock"));
  serve({ ascope: {} });
  assert.equal(run("update").status, "incompatible");
  assert.equal(run("--version"), "0.1.0");
  assert.ok(!fs.existsSync(skill));
});

test("a failed skill swap restores the previous tree and a second update repairs it", (t) => {
  const { run, skill } = sandbox(t);
  run("skill install");
  const error = run("update", { FAIL_SKILL_RENAME: "1" }, 7);
  assert.equal(error.code, "SKILL_SYNC");
  assert.match(error.message, /CLI 0\.2\.0 installed/);
  assert.equal(run("--version"), "0.2.0");
  assert.equal(fs.readFileSync(path.join(skill, "SKILL.md"), "utf8"), "skill 0.1.0");
  assert.equal(run("update").skill, "updated");
  assert.equal(fs.readFileSync(path.join(skill, "SKILL.md"), "utf8"), "skill 0.2.0");
});
