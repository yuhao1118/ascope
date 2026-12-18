// Layouts store native TabType numbers. Recheck this mapping when upgrading AdvantageScope.
export const Tab = {
  documentation: 0,
  graph: 1,
  field2d: 2,
  field3d: 3,
  table: 4,
  console: 5,
  statistics: 6,
  video: 7,
  joysticks: 8,
  swerve: 9,
  mechanism: 10,
  points: 11,
  metadata: 12,
} as const;

export const types = Object.entries(Tab)
  .sort(([, a], [, b]) => a - b)
  .map(([name]) => name);
export const fieldKinds = [
  "Raw",
  "Boolean",
  "Number",
  "String",
  "BooleanArray",
  "NumberArray",
  "StringArray",
  "Empty",
];

export const displays = [
  "Documentation",
  "Line Graph",
  "2D Field",
  "3D Field",
  "Table",
  "Console",
  "Statistics",
  "Video",
  "Joysticks",
  "Swerve",
  "Mechanism",
  "Points",
  "Metadata",
];

export const modes = ["nt4", "nt4-akit", "nt4-systemcore", "phoenix", "rlog", "ftcdashboard"];

export const extensions = ["wpilog", "wpilogxz", "rlog", "hoot", "revlog", "log", "csv", "dslog", "dsevents"];

export const catalog = types.map((type, i) => ({
  type,
  display: displays[i],
  creatable: i !== Tab.documentation,
  singleton: i === Tab.documentation || i === Tab.metadata,
  docs:
    "https://docs.advantagescope.org/" +
    (i ? "tab-reference/" + ["", "line-graph", "2d-field", "3d-field", ...types.slice(4)][i] + "/" : ""),
}));
