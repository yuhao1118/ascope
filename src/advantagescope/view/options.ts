import { Tab } from "../../core/catalog.js";
import type { Options } from "../../core/result.js";
import { fail, type Draft } from "./draft.js";

export function viewOptions(draft: Draft, opts: Options, types: string[]) {
  const { id, log, lookup, schema, raw, type, choices, fields, models, variants, cameras, customCameras, n } =
    draft;
  const w = window as any;
  if (opts.key && opts.binding) fail("USAGE", "Choose --key or --binding");
  if (opts.key && !log.getFieldKeys().includes(opts.key)) fail("NO_KEY", "Unknown field");
  const key = opts.binding ? lookup(opts.binding).key : opts.key;
  const filtered = key
    ? schema.filter((x) =>
        x.sourceTypes.some((k: string) => k === log.getStructuredType(key) || k === raw[log.getType(key)]),
      )
    : schema;
  return {
    tab: id,
    type: types[type],
    roles: [...new Set(filtered.map((x) => x.role))],
    schema: filtered,
    settings: choices,
    fields,
    models,
    variants,
    cameras:
      type === Tab.field3d
        ? {
            fixed: cameras,
            custom: customCameras.map((name, i) => ({ name, index: cameras.length + i })),
            orbitField: -1,
            orbitRobot: -2,
            driverStationAuto: -3,
            blue: [-4, -5, -6],
            red: [-7, -8, -9],
          }
        : undefined,
    units: type === Tab.graph ? Object.keys(n.Units?.GROUP_BY_UNIT ?? {}) : undefined,
    assetFailures: w.assets.loadFailures,
  };
}
