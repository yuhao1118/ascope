// Track indexing and live connections separately. Fields from a previous source can survive a switch.
export function sourceStatus(modes: string[], native: any) {
  const w = window as any,
    s = w.selection;
  const title = document.title.replace(/ — AdvantageScope$/, "");
  const live = s.getCurrentLiveTime();
  const files = w.sidebar.getFilenames();
  const sources = (native.historicalSources ?? []).map(({ source }: any, i: number) => ({
    name: files[i],
    id: source.UUID,
    prefix: source.keyPrefix,
    state: ["waiting", "reading", "indexing", "decoding", "idle", "error", "stopped"][source.status],
    loading: source.getLoadingFields().size,
  }));
  const active = native.liveActive && native.liveSource;
  let state = "unknown";
  if (active)
    state = [
      "waiting",
      w.log.getFieldCount() ? "disconnected" : "searching",
      "connected",
      "error",
      "stopped",
    ][active.status];
  else if (sources.length)
    state = sources.some((x: any) => x.state === "error")
      ? "error"
      : sources.every((x: any) => ["idle", "decoding"].includes(x.state))
        ? "indexed"
        : "loading";
  else if (live !== null) state = "connected";
  else if (files.length && w.log.getFieldCount() && !/ \(Loading\)$/.test(title)) state = "indexed";
  return {
    title,
    sources,
    files,
    modes,
    subscription: w.preferences.liveSubscribeMode,
    discardSec: w.preferences.liveDiscard,
    connection: active
      ? w.__ascopeLive?.source === active
        ? w.__ascopeLive.plan
        : { address: active.address }
      : null,
    state,
    liveSec: live,
    range: w.log.getTimestampRange(),
    fields: w.log.getFieldCount(),
    keys: w.log.getFieldKeys().length,
    loading: w.getLoadingFields().size,
  };
}
