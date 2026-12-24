import { Tab, fieldKinds } from "../../core/catalog.js";

function bindingAxes(type: number, controller: any) {
  switch (type) {
    case Tab.graph:
      return ["left", "right", "discrete"];
    case Tab.table:
      return ["columns"];
    case Tab.console:
      return ["messages"];
    default:
      return controller.sourceList ? ["sources"] : [];
  }
}

type SourceConfig = {
  key: string;
  sourceTypes: string[];
  options: { key: string; values: string[] }[];
  parentKey?: string;
  childOf?: string | string[];
};

// The active controller defines roles. Options depend on the field, installed models and first visible robot.
export function schemaFor(tab: any, old: any) {
  const { type, controller: c, renderer } = tab;
  const w = window as any;
  const raw = fieldKinds;
  const selection = (element: any) => Array.from(element.options, (o: any) => o.value);
  const fields: string[] = c.FIELD_SELECT ? selection(c.FIELD_SELECT) : [];
  const game = old.state?.game ?? old.state?.field;
  const models =
    type === Tab.field3d
      ? w.assets.robots.filter((x: any) => !!x.isFTC === game.startsWith("FTC:")).map((x: any) => x.name)
      : [];
  const variants =
    w.assets.field3ds.find((f: any) => f.id === game)?.gamePieces.map((x: any) => x.name) ?? [];

  const axes = bindingAxes(type, c);
  const aliases: Record<string, string> = {
    swerveModuleVelocities: "module-velocities",
    rotationOverride: "rotation",
    rotationOverrideLegacy: "rotation",
    rotationLegacy: "rotation",
    aprilTagIDs: "tag-ids",
  };
  const role = (axis: string, key: string) =>
    type === Tab.graph ? axis : (aliases[key] ?? key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()));
  const configs = (axis: string): SourceConfig[] => {
    if (type === Tab.table) return [{ key: "column", sourceTypes: raw, options: [] }];
    if (type === Tab.console)
      return [
        {
          key: "message",
          sourceTypes: [
            "String",
            "Console",
            "ConsoleLineTimestamp",
            "ErrorInfoTimestamp",
            "ProgramCrashInfoTimestamp",
          ],
          options: [],
        },
      ];
    return (type === Tab.graph ? c[axis + "SourceList"] : c.sourceList).config.types;
  };
  const schema = axes.flatMap((axis) =>
    configs(axis).map((z) => ({
      axis,
      role: role(axis, z.key),
      style: type === Tab.graph ? z.key : undefined,
      sourceTypes: z.sourceTypes,
      parentKey: z.parentKey,
      childOf: z.childOf,
      options: z.options.map((o) => ({ name: o.key, values: o.values })),
    })),
  );

  const choices: Record<string, any> = Object.create(null);
  if (type === Tab.graph) {
    for (const side of ["left", "right"]) {
      choices[side + "Range"] = "auto or [min,max]";
      choices[side + "Filter"] = ["none", "differentiate", "integrate"];
      choices[side + "Units"] = "auto, unit name, or JSON {type,from,to,factor}";
    }
    choices.showRobotMode = "boolean";
  }
  if (type === Tab.field2d || type === Tab.swerve) choices.orientation = [0, 1, 2, 3];
  if (type === Tab.field2d) choices.size = ["small", "medium", "large"];
  const primary =
    type === Tab.field3d
      ? (renderer.implementation?.primaryRobotModel ??
        old.state.sources.find((x: any) => x.visible && x.type === "robot")?.options.model)
      : null;
  const cameras =
    w.assets.robots.find((v: any) => v.name === primary)?.cameras?.map((v: any) => v.name) ?? [];
  // The renderer's native camera order is fixed model cameras followed by rendered camera objects.
  // Do not guess which hidden or unavailable camera objects the renderer has actually indexed.
  const customCameras: string[] =
    type === Tab.field3d ? (renderer.implementation?.cameraObjectNames ?? []) : [];
  if (type === Tab.field3d)
    Object.assign(choices, {
      camera: "integer",
      fov: "degrees",
      cameraPosition: "[x,y,z]",
      cameraTarget: "[x,y,z]",
    });
  if (type === Tab.console) Object.assign(choices, { filter: "text", highlight: "boolean" });
  if (type === Tab.statistics)
    Object.assign(choices, {
      timeRange: selection(c.TIME_RANGE),
      rangeMin: "number",
      rangeMax: "number",
      stepSize: "positive",
    });
  if (type === Tab.joysticks) c.SELECTS.forEach((s: any, i: number) => (choices["slot" + i] = selection(s)));
  if (type === Tab.swerve)
    Object.assign(choices, { sizeX: "positive", sizeY: "positive", maxSpeed: "positive" });
  if (type === Tab.points)
    Object.assign(choices, {
      width: "positive",
      height: "positive",
      orientation: selection(c.ORIENTATION),
      origin: selection(c.ORIGIN),
    });

  return {
    raw,
    fields,
    game,
    models,
    variants,
    axes,
    role,
    configs,
    schema,
    choices,
    cameras,
    customCameras,
  };
}
