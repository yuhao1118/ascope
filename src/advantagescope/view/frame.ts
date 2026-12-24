import { Tab } from "../../core/catalog.js";
import { timestampBound } from "../data/timestamps.js";

// Override the synchronous time getter for one frame only, preserving its original property descriptor.
export function readFrame(tab: any, cursor: number, meta: object) {
  const w = window as any,
    s = w.selection,
    log = w.log;
  const { type, controller: c, renderer: r } = tab;
  const descriptor = Object.getOwnPropertyDescriptor(s, "getRenderTime");
  let result: any;
  try {
    s.getRenderTime = () => cursor;
    result = c.getCommand();
  } finally {
    if (descriptor) Object.defineProperty(s, "getRenderTime", descriptor);
    else delete s.getRenderTime;
  }
  if (type === Tab.graph) {
    // LineGraphController clips traces to its viewport, even for a different requested time.
    const [start, end] = result.timeRange;
    if (cursor < start || cursor > end)
      return {
        ...meta,
        ready: false,
        visible: result.timeRange,
        reason:
          "Time outside the visible graph. Use data sample for raw values or time range to move the graph.",
      };
    for (const name of ["leftFields", "rightFields", "discreteFields"]) {
      result[name] = result[name].map(({ timestamps, values, changeTimestamps, ...field }: any) => {
        const i = timestampBound(timestamps, cursor, "upper") - 1;
        if (field.type === "samples") {
          // The sample markers and change values have different indices in Beta 2.
          const change = timestampBound(changeTimestamps, cursor, "upper") - 1;
          return {
            ...field,
            sampleSec: timestamps[i] ?? null,
            valueChangedSec: changeTimestamps[change] ?? null,
            value: values[change] ?? null,
          };
        }
        return { ...field, sampleSec: timestamps[i] ?? null, value: values[i] ?? null };
      });
    }
  }
  if (type === Tab.joysticks) {
    const slots = c.saveState();
    let index = 0;
    result = slots.map((layout: string, slot: number) => {
      if (layout === "None") return { slot, configured: false };
      const value = result[index++];
      const ks: string[] = log.getFieldKeys();
      const fields = ks.filter((k) =>
        c
          .getActiveFields()
          .some(
            (key: string) => key.endsWith(String(slot)) && k.replace(/^\/Log\d+/, "").startsWith(key + "/"),
          ),
      );
      const available = fields.some((k) => log.getField(k)?.getTimestamps()[0] <= cursor);
      const nameKey = fields.find((k) => k.endsWith("/Name") || k.endsWith("/name"));
      const names = nameKey && log.getString(nameKey, cursor, cursor);
      return {
        slot,
        configured: true,
        available,
        name: names && names.timestamps[0] <= cursor ? names.values[0] : null,
        ...value,
      };
    });
  }

  const state = c.saveState();
  const sources =
    type === Tab.graph
      ? [...state.leftSources, ...state.rightSources, ...state.discreteSources]
      : type === Tab.mechanism
        ? state
        : (state.sources ?? []);
  const visible = sources.filter((x: any) => x.visible);
  const keys = new Set(log.getFieldKeys());
  const missing = visible.map((x: any) => x.logKey).filter((key: string) => !keys.has(key));
  const ready =
    type === Tab.joysticks
      ? result.some((slot: any) => slot.available)
      : result != null && visible.length > 0 && !missing.length;
  return {
    ...meta,
    ready,
    missing,
    reason: ready ? undefined : missing.length ? "Unavailable bindings" : "No visible data",
    data: result,
    camera: type === Tab.field3d ? (r.saveState() ?? r.stateRestoreCache) : undefined,
  };
}
