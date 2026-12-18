import type { Options } from "../core/result.js";

export const version = "27.0.0-alpha-6";

// Pass only serializable data across CDP. Resolve private app objects inside the target window.
export type Request = {
  command: string;
  words: string[];
  opts: Options;
  timeout: number;
  layout?: any;
  types: string[];
  modes: string[];
  settings: Record<string, string>;
  prefixes: string[];
  recipe?: any;
};

export function probe() {
  const w = window as any;
  return {
    version: w.appVersion,
    ready: !!(
      w.platform &&
      w.assets &&
      w.preferences &&
      w.messagePort?.onmessage &&
      w.log?.getFieldKeys &&
      w.tabs?.saveState &&
      w.selection?.getMode
    ),
    assetFailures: w.assets?.loadFailures,
    liveMode: w.preferences?.liveMode,
  };
}
