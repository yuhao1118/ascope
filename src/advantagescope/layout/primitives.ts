export const bad = (message: string) => ({ error: "INVALID_LAYOUT", message });

export const positive = (v: any) => Number.isFinite(v) && v > 0;

export const vector = (v: any, len: number) =>
  Array.isArray(v) && v.length === len && v.every(Number.isFinite);

// Some layers need a preceding parent. Orphaned children break native SourceList restoration.
export const list = (items: any, allowed: string[]) => {
  let parent = "";
  return (
    Array.isArray(items) &&
    items.every((item: any) => {
      if (
        !item ||
        !allowed.includes(item.type) ||
        typeof item.logKey !== "string" ||
        typeof item.logType !== "string" ||
        typeof item.visible !== "boolean" ||
        !item.options ||
        typeof item.options !== "object" ||
        Array.isArray(item.options) ||
        !Object.values(item.options).every((x) => typeof x === "string")
      )
        return false;
      const child: Record<string, string[]> = {
        component: ["robot", "ghost", "plusSplit", "crossSplit", "circleSplit"],
        vision: ["robot", "ghost", "camera"],
        mechanism: ["robot", "ghost"],
        swerveModuleVelocities: ["robot", "ghost"],
        rotationOverride: ["robot", "ghost"],
        rotationOverrideLegacy: ["robot", "ghost"],
        aprilTagIDs: ["aprilTag"],
        relativeError: ["reference"],
        absoluteError: ["reference"],
      };
      if (Object.hasOwn(child, item.type) && !(item.type === "mechanism" && allowed.length === 1)) {
        if (!child[item.type].includes(parent)) return false;
      } else parent = item.type;
      return true;
    })
  );
};
