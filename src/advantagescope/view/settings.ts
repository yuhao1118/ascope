import { Tab } from "../../core/catalog.js";
import { fail, type Draft } from "./draft.js";

function vector(value: any, length: number) {
  const a = typeof value === "string" ? JSON.parse(value) : value;
  if (!Array.isArray(a) || a.length !== length || !a.every(Number.isFinite))
    fail("USAGE", "Expected numeric vector");
  return a;
}

// Map CLI settings to native controller or renderer fields. Check histogram bounds after applying all values.
export function setValues(draft: Draft, values: Record<string, any>) {
  const { type, c, choices, next, cameras, customCameras, n } = draft;
  const w = window as any;
  for (const [k, input] of Object.entries(values)) {
    if (!Object.hasOwn(choices, k)) fail("USAGE", "Unsupported setting " + k);
    const choice = choices[k];
    let v = input;
    if (choice === "boolean") {
      if (!["true", "false"].includes(String(v))) fail("USAGE", "Expected a boolean");
      v = String(v) === "true";
    }
    if (
      ["positive", "integer", "number", "degrees"].includes(choice) ||
      (type !== Tab.points && k === "orientation")
    ) {
      if (
        !["number", "string"].includes(typeof v) ||
        String(v).trim() === "" ||
        !Number.isFinite(+v) ||
        (choice === "positive" && +v <= 0) ||
        (choice === "integer" && !Number.isInteger(+v)) ||
        (choice === "degrees" && (+v < 1 || +v > 179))
      )
        fail("USAGE", "Invalid " + k);
      v = +v;
    }
    if (
      type === Tab.statistics &&
      k === "timeRange" &&
      String(v).startsWith("live") &&
      w.selection.getCurrentLiveTime() === null
    )
      fail("NOT_LIVE", "Live range requires a live source");
    if (type === Tab.points && ["width", "height"].includes(k) && !Number.isInteger(v))
      fail("USAGE", "Dimensions must be integers");
    if (Array.isArray(choice) && !choice.includes(v)) fail("USAGE", "Invalid " + k + ". See view options");
    if (type === Tab.joysticks) next.state[Number(k.slice(4))] = v;
    else if (type === Tab.console) {
      if (k === "filter") next.filter = String(v);
      else next.renderer.highlight = v;
    } else if (type === Tab.field3d) {
      if (!next.renderer) fail("DATA_NOT_READY", "Select the 3D field until its camera initializes");
      if (k === "cameraPosition" || k === "cameraTarget") v = vector(v, 3);
      if (k === "camera" && (v < -9 || v >= cameras.length + customCameras.length))
        fail("USAGE", "Invalid camera index");
      next.renderer[k === "camera" ? "cameraIndex" : k === "fov" ? "orbitFov" : k] = v;
    } else if (type === Tab.graph && k.endsWith("Range")) {
      const pair = v === "auto" ? null : vector(v, 2);
      if (pair && pair[0] >= pair[1]) fail("USAGE", "Range must increase");
      next.state[k.replace("Range", "LockedRange")] = pair;
    } else if (type === Tab.graph && k.endsWith("Units")) {
      if (typeof v === "string" && v.startsWith("{")) v = JSON.parse(v);
      const units = n.Units?.GROUP_BY_UNIT ?? {};
      const setting = { autoTarget: null as null | string, preset: null as any };
      if (typeof v === "object" && v !== null) {
        if (
          !Number.isFinite(v.factor) ||
          (v.type !== null && (!Object.hasOwn(units, v.from) || units[v.from] !== units[v.to]))
        )
          fail("USAGE", "Invalid unit conversion");
        setting.preset = { type: v.type, from: v.from, to: v.to, factor: v.factor };
      } else if (v !== "auto") {
        if (!Object.hasOwn(units, v)) fail("USAGE", "Invalid target unit");
        setting.autoTarget = v;
      }
      next.state[k.replace("Units", "UnitConversion")] = setting;
    } else next.state[k] = type === Tab.graph && k.endsWith("Filter") ? choice.indexOf(v) : v;
  }
  if (
    type === Tab.statistics &&
    (next.state.rangeMax <= next.state.rangeMin ||
      (next.state.rangeMax - next.state.rangeMin) / next.state.stepSize > c.MAX_BINS)
  )
    fail("USAGE", "Invalid histogram bounds or too many bins");
}
