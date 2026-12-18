import { readFileSync } from "node:fs";

const linux = [
  { os: "ubuntu-latest", node: "22.15.0" },
  { os: "ubuntu-latest", node: "24.x" },
];
const windows = { os: "windows-latest", node: "24.x" };
const mac = { os: "macos-latest", node: "22.15.0" };

function isDocumentation(file) {
  // Skill Markdown ships with the package and requires cross-platform installation tests.
  return /^[^/]+\.md$/.test(file) || /^(docs|specs)\/.*\.md$/s.test(file);
}

function selectJobs() {
  // Publication reuses CI with the caller's workflow_dispatch event.
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") return [...linux, windows, mac];

  const files = readFileSync(0, "utf8").split("\0").filter(Boolean);
  const docsOnly = files.length > 0 && files.every(isDocumentation);
  if (process.env.ADVISORY_MACOS === "true") return docsOnly ? [] : [mac];
  return docsOnly ? linux : [...linux, windows];
}

console.log(`jobs=${JSON.stringify(selectJobs())}`);
