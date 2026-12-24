import { bounded } from "./bounded.js";
import { fieldKinds } from "../core/catalog.js";
import type { Request } from "./protocol.js";
import { sampleFields } from "./data/sample.js";
import { loadField } from "./data/load.js";
import { timestampBound } from "./data/timestamps.js";

const kinds = fieldKinds;

export function data(request: Request, n: any = {}) {
  const { command } = request;
  if (command === "data sample") return sampleFields(request, n);
  if (command === "data get" || command === "data series") return readSamples(request, n);
  return describe(request, n);
}

function describe({ command, words, opts }: Request, n: any) {
  const w = window as any,
    log = w.log;
  const key = words[0],
    limit = Number(opts.limit ?? 50),
    offset = Number(opts.offset ?? 0);
  const keys: string[] = log.getFieldKeys();
  if (command === "data tree") {
    let children = log.getFieldTree();
    const parts = String(opts.prefix ?? "")
      .split("/")
      .filter(Boolean);
    for (const part of parts) {
      if (!Object.hasOwn(children, part)) return { error: "NO_KEY", message: "Unknown field tree path" };
      children = children[part].children;
    }
    const names = Object.keys(children).sort();
    return {
      items: names.slice(offset, offset + limit).map((name) => ({
        name,
        path: "/" + [...parts, name].join("/"),
        key: children[name].fullKey,
        children: Object.keys(children[name].children).length,
      })),
      offset,
      limit,
      total: names.length,
      truncated: offset + limit < names.length,
    };
  }

  if (command === "data describe") {
    if (!keys.includes(key)) return { error: "NO_KEY", message: "Unknown field" };
    const origin =
      n.historicalSources?.find(
        ({ source }: any) => source.keyPrefix && key.startsWith(source.keyPrefix + "/"),
      ) ?? n.historicalSources?.[0];
    return {
      key,
      name: key.split("/").at(-1),
      type: kinds[log.getType(key)],
      structured: log.getStructuredType(key),
      wpilibType: log.getWpilibType(key),
      generated: log.isGenerated(key),
      metadata: log.getMetadataString(key),
      unit: log.getUnit(key),
      source: origin?.source.UUID ?? null,
      loading: w.getLoadingFields().has(key),
    };
  }

  if (command === "data list") {
    const matches = keys.filter((k) => k.includes(String(opts.match ?? ""))).sort();
    const items = matches.slice(offset, offset + limit).map((k) => ({
      key: k,
      type: kinds[log.getType(k)],
      structured: log.getStructuredType(k),
      generated: log.isGenerated(k),
    }));
    return { items, offset, limit, total: matches.length, truncated: offset + limit < matches.length };
  }
}

async function readSamples(request: Request, n: any) {
  const { command, words, opts } = request;
  const w = window as any,
    log = w.log;
  const key = words[0],
    limit = Number(opts.limit ?? 50),
    offset = Number(opts.offset ?? 0);
  const keys: string[] = log.getFieldKeys();
  // A failed connection can leave the previous log object visible in the Hub.
  if (
    typeof document !== "undefined" &&
    ((n.liveActive && n.liveSource?.status !== 2) ||
      / \((Searching|Loading|Error|Disconnected)\) — AdvantageScope$/.test(document.title))
  )
    return { error: "SOURCE_NOT_READY", message: "Check source status before reading cached values" };
  if (!keys.includes(key))
    return { error: "NO_KEY", message: "Unknown key. Check data list, including NT: prefixes." };
  const point = command === "data get";
  const [originSec, end] = log.getTimestampRange();
  const base = opts.absolute ? 0 : originSec;
  const implicit = point && opts.at === undefined;
  const from = point
    ? implicit
      ? (w.selection.getSelectedTime() ?? end)
      : base + Number(opts.at)
    : base + Number(opts.from);
  const to = point ? from : base + Number(opts.to);
  if (from > to || (!implicit && (from < originSec || to > end)))
    return {
      error: "OUT_OF_RANGE",
      message: "Expected times in " + (originSec - base) + ".." + (end - base),
    };
  if (log.getType(key) === 7)
    return {
      key,
      type: "Empty",
      structured: log.getStructuredType(key),
      children: keys.filter((k) => k.startsWith(key + "/")).slice(0, limit),
    };
  const live = w.selection.getCurrentLiveTime() !== null;
  const error = await loadField(request, implicit);
  if (error) return error;
  const field = log.getField(key);
  const timestamps: number[] = field.getTimestamps();
  if (log.getType(key) === 0)
    return {
      key,
      type: kinds[log.getType(key)],
      structured: log.getStructuredType(key),
      children: log
        .getFieldKeys()
        .filter((k: string) => k.startsWith(key + "/"))
        .slice(0, limit),
      hint: "Use data list --match with the parent key and read a decoded child.",
    };

  const requestedSec =
    implicit && live && [0, 3].includes(w.selection.getMode()) ? w.selection.getCurrentLiveTime() : from;

  function sample(i: number) {
    return {
      sampleSec: timestamps[i],
      relativeSec: timestamps[i] - originSec,
      value: field.data.values[i],
    };
  }

  let result;
  if (point) {
    const index = timestampBound(timestamps, requestedSec, "upper") - 1;
    if (index < 0) return { error: "NO_SAMPLE", message: "No sample at or before the requested time" };
    result = { key, originSec, requestedSec, ...sample(index) };
  } else {
    const sampling = opts.sampling ?? "changes";
    const allSamples = sampling === "samples";

    // The native sample index includes reconstructed AdvantageKit loop cycles. Values are
    // still held from the last change; neither index is a hardware acquisition timeline.
    const seriesTimes: number[] = allSamples ? log.getSampleTimestamps([key], from, to) : timestamps;
    const first = timestampBound(seriesTimes, from, "lower");
    const total = timestampBound(seriesTimes, to, "upper") - first;
    const pageSize = Math.max(0, Math.min(limit, total - offset));

    const items = Array.from({ length: pageSize }, (_, i) => {
      const seriesIndex = first + offset + i;
      if (!allSamples) return sample(seriesIndex);

      const sampleSec = seriesTimes[seriesIndex];
      const changeIndex = timestampBound(timestamps, sampleSec, "upper") - 1;
      return {
        sampleSec,
        relativeSec: sampleSec - originSec,
        value: changeIndex < 0 ? null : field.data.values[changeIndex],
        valueChangedSec: timestamps[changeIndex] ?? null,
      };
    });

    result = {
      key,
      originSec,
      fromSec: from,
      toSec: to,
      ...(allSamples ? { sampling } : {}),
      items,
      total,
      offset,
      limit,
      truncated: offset + limit < total,
    };
  }
  return bounded(result, "Reduce --limit or read a child key");
}
