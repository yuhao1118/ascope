import { Tab } from "../../core/catalog.js";
import { bad, positive, vector, list } from "./primitives.js";

function validateField(v: any, w: any, invalid: () => ReturnType<typeof bad>) {
  const inspect = !w;
  const c = v.controller,
    r = v.renderer;
  const three = v.type === Tab.field3d,
    field = three ? c?.game : c?.field;
  const asset = (three ? w?.assets.field3ds : w?.assets.field2ds)?.find((x: any) => x.id === field);
  if (typeof field !== "string" || (!inspect && !asset && !/^(FRC|FTC):(Axes|Evergreen)$/.test(field)))
    return bad("Unknown field " + field);
  if (
    !list(c.sources, [
      "robot",
      "ghost",
      "vision",
      "swerveModuleVelocities",
      "rotationOverride",
      "rotationOverrideLegacy",
      "trajectory",
      "heatmap",
      "camera",
      ...(three
        ? ["component", "mechanism", "gamePiece", "aprilTag", "aprilTagIDs", "axes", "cone"]
        : ["arrow"]),
    ])
  )
    return invalid();
  if (!three) {
    if (![0, 1, 2, 3].includes(c.orientation) || !["large", "medium", "small"].includes(c.size))
      return invalid();
    // Beta 2's 2D renderer persists its own camera state. Keep old null states inspectable offline,
    // but require the real Beta 2 state for a live save or restore.
    if (
      r === null
        ? !inspect
        : !r ||
          !positive(r.zoom) ||
          !vector(r.pan, 2) ||
          ![0, 1, 2].includes(r.trackingMode) ||
          typeof r.isFTC !== "boolean"
    )
      return invalid();
  }
  if (
    three &&
    r !== null &&
    (!Number.isInteger(r.cameraIndex) ||
      !positive(r.orbitFov) ||
      !vector(r.cameraPosition, 3) ||
      !vector(r.cameraTarget, 3))
  )
    return invalid();
  if (!inspect && three)
    for (const item of c.sources) {
      if (
        ["robot", "ghost"].includes(item.type) &&
        !w.assets.robots.some((x: any) => x.name === item.options.model)
      )
        return bad("Missing robot model");
      if (item.type === "gamePiece" && !asset?.gamePieces.some((x: any) => x.name === item.options.variant))
        return bad("Missing variant");
    }
}

export function validateTab(v: any, i: number, types: string[], warnings: string[], w: any) {
  const inspect = !w;
  const c = v.controller,
    r = v.renderer;
  const invalid = () => bad("Invalid " + types[v.type] + " state at tab " + i);
  if (![Tab.documentation, Tab.field2d, Tab.field3d, Tab.console].includes(v.type) && r !== null)
    return invalid();
  switch (v.type) {
    case Tab.documentation:
      if (c !== null || typeof r !== "string") return invalid();
      break;
    case Tab.graph:
      for (const axis of ["left", "right"]) {
        const range = c?.[axis + "LockedRange"];
        if (
          !list(c?.[axis + "Sources"], ["stepped", "smooth", "points"]) ||
          !(range === null || vector(range, 2)) ||
          !c[axis + "UnitConversion"] ||
          ![0, 1, 2].includes(c[axis + "Filter"])
        )
          return invalid();
      }
      if (
        !list(c.discreteSources, ["graph", "stripes", "alerts", "samples", "commandsV3"]) ||
        typeof c.showRobotMode !== "boolean"
      )
        return invalid();
      break;
    case Tab.field2d:
    case Tab.field3d:
      return validateField(v, w, invalid);
    case Tab.table:
      if (!Array.isArray(c) || !c.every((key: any) => typeof key === "string")) return invalid();
      break;
    case Tab.console:
      if (!(c === null || typeof c === "string") || typeof r?.highlight !== "boolean") return invalid();
      warnings.push("Console filters are transient");
      break;
    case Tab.statistics:
      if (
        !list(c?.sources, ["independent", "reference", "relativeError", "absoluteError"]) ||
        !positive(c.stepSize) ||
        !Number.isFinite(c.rangeMin) ||
        !Number.isFinite(c.rangeMax) ||
        c.rangeMin >= c.rangeMax ||
        !["visible", "full", "enabled", "auto", "teleop", "live-30", "live-10"].includes(c.timeRange)
      )
        return invalid();
      break;
    case Tab.video:
      warnings.push("Video media and sync are not saved");
      if (c !== null) return invalid();
      break;
    case Tab.joysticks:
      if (
        !Array.isArray(c) ||
        c.length !== 6 ||
        !c.every(
          (x: any) =>
            typeof x === "string" &&
            (inspect ||
              ["None", "Generic Joystick"].includes(x) ||
              w.assets.joysticks.some((j: any) => j.name === x)),
        )
      )
        return invalid();
      break;
    case Tab.swerve:
      if (
        !list(c?.sources, ["moduleVelocities", "robotVelocities", "rotation", "rotationLegacy"]) ||
        ![c.maxSpeed, c.sizeX, c.sizeY].every(positive) ||
        ![0, 1, 2, 3].includes(c.orientation)
      )
        return invalid();
      break;
    case Tab.mechanism:
      if (!list(c, ["mechanism"])) return invalid();
      break;
    case Tab.points:
      if (
        !list(c?.sources, [
          "plus",
          "cross",
          "circle",
          "plusSplit",
          "crossSplit",
          "circleSplit",
          "component",
        ]) ||
        !positive(c.width) ||
        !positive(c.height) ||
        !["xr,yd", "xr,yu", "xu,yl"].includes(c.orientation) ||
        !["ul", "ur", "ll", "lr", "c"].includes(c.origin)
      )
        return invalid();
      break;
    case Tab.metadata:
      if (c !== null) return invalid();
  }
}
