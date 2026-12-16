#!/usr/bin/env node
import { view } from "./advantagescope/view.js";
import { layout } from "./advantagescope/layout.js";
import fs from "node:fs";
import { parse } from "./core/arguments.js";
import { clock, emit, failure, Failure } from "./core/result.js";
import { lock, session } from "./session/app.js";
import { Client, select } from "./cdp/client.js";
import { probe, version, hub, type Request } from "./advantagescope/hub.js";
import { data } from "./advantagescope/data.js";
import { skill } from "./commands/skill.js";
import { readLog, readLayout, save } from "./commands/files.js";

const argv = process.argv.slice(2);
let command = "parse";
const json = argv.includes("--json");
function check(result: any) {
  if (!result?.error) return result;
  const code = result.error;
  const errors: Record<string, number> = { USAGE: 2, UNSUPPORTED: 4, TIMEOUT: 6, INVALID_LAYOUT: 7 };
  throw new Failure(
    code,
    result.message,
    errors[code] ?? 5,
    result.hint ?? "",
    code === "BUSY" || code === "DATA_NOT_READY",
  );
}
async function run() {
  const args = parse(argv);
  command = args.command;
  const { opts, words, help } = args;
  if (help) return help;
  if (command === "version")
    return JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  if (command.startsWith("skill ")) return skill(command, opts);
  if (typeof WebSocket === "undefined") throw new Failure("NODE_VERSION", "Use Node >=22.15", 4);
  const left = clock(Number(opts.timeout ?? 15000));
  const unlock = opts.port ? undefined : lock("session-" + (opts.session ?? "default"));
  try {
    const context = await session(command, opts, left);
    if (!("hubs" in context) || !context.hubs) return context;
    const target = select(context.hubs, opts.window as string);
    const release = lock("hub-" + context.port + "-" + target.id);
    try {
      const client = await Client.connect(target, left);
      try {
        const info = await client.call(probe);
        if (!info?.ready || info.version !== version) {
          if (command === "snapshot")
            return { window: target.id, ...info, compatible: false, actions: ["doctor", "window list"] };
          throw new Failure(
            "UNSUPPORTED",
            "Expected a ready AdvantageScope " + version + " Hub",
            4,
            "Run ascope doctor",
          );
        }
        const request: Request = { command, words, opts, timeout: 0 };
        if (command === "source open") words[0] = readLog(words[0]);
        if (command === "layout load") request.layout = readLayout(words[0]);
        request.timeout = Math.max(0, left() - 300);
        if (command === "screenshot") {
          const state = check(await client.call(hub, request));
          const png = await client.screenshot();
          if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47)
            throw new Failure("CAPTURE", "Invalid PNG");
          return {
            path: save(words[0], png, !!opts.overwrite),
            width: png.readUInt32BE(16),
            height: png.readUInt32BE(20),
            tab: state.tab,
            time: state.time,
          };
        }
        const fn = command.startsWith("data ")
          ? data
          : command.startsWith("view ")
            ? view
            : command.startsWith("layout ")
              ? layout
              : hub;
        const result = check(await client.call(fn, request));
        if (command === "layout save")
          return { path: save(words[0], JSON.stringify(result, null, 2), !!opts.overwrite) };
        if (command === "snapshot") return { window: target.id, ...result };
        return result;
      } finally {
        client.close();
      }
    } finally {
      release();
    }
  } finally {
    unlock?.();
  }
}
try {
  const result = await run();
  emit(json, command, result);
} catch (error) {
  emit(json, command, null, failure(error));
}
