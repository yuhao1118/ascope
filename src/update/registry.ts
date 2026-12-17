import { createHash } from "node:crypto";
import { version as desktop } from "../advantagescope/protocol.js";
import { manifest } from "./state.js";
import { Failure } from "../core/result.js";

const registry = "https://registry.npmjs.org/ascope/";
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
type Release = {
  name: string;
  version: string;
  engines?: { node?: string };
  ascope?: { protocol?: number; advantageScope?: string };
  dist?: { integrity?: string; tarball?: string };
  bin?: { ascope?: string };
};

function valid(version: string) {
  return (
    typeof version === "string" &&
    stable.test(version) &&
    version.split(".").every((n) => Number.isSafeInteger(+n))
  );
}

function compare(a: string, b: string) {
  const parts = b.split(".");
  return a.split(".").reduce((order, n, i) => order || +n - Number(parts[i]), 0);
}

// The publisher declares compatibility explicitly. Unknown engine ranges fail closed.
export function compatibility(pkg: Release, current: string, node = process.versions.node) {
  if (pkg?.name !== "ascope" || !valid(pkg.version))
    throw new Failure("INVALID_RELEASE", "Invalid npm release metadata", 5);
  if (!valid(current)) return "incompatible";
  if (compare(pkg.version, current) <= 0) return "current";
  const engine = pkg.engines?.node;
  const minimum = typeof engine === "string" && engine.match(/^>=(.+)$/)?.[1];
  if (
    !minimum ||
    !valid(minimum) ||
    !valid(node) ||
    compare(node, minimum) < 0 ||
    !pkg.ascope?.protocol ||
    pkg.ascope.protocol !== manifest().ascope.protocol ||
    pkg.ascope.advantageScope !== desktop ||
    pkg.bin?.ascope !== "dist/cli.js"
  )
    return "incompatible";
  return "available";
}

export function timeout(): never {
  throw new Failure(
    "TIMEOUT",
    "Update check timed out",
    6,
    "Retry ascope update with a longer --timeout",
    true,
  );
}

async function download(url: string, limit: number, ms: number) {
  if (ms <= 0) timeout();
  const signal = AbortSignal.timeout(Math.ceil(ms));
  try {
    const response = await fetch(url, { redirect: "error", signal });
    if (!response.ok || !response.body) throw new Error();
    const chunks: Uint8Array[] = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > limit) throw new Error();
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch {
    if (signal.aborted) timeout();
    throw new Failure("REGISTRY", "Could not fetch ascope from npm", 5, "Check network and retry", true);
  }
}

export async function latest(ms: number): Promise<Release> {
  const bytes = await download(registry + "latest", 1024 * 1024, ms);
  try {
    return JSON.parse(bytes.toString());
  } catch {
    throw new Failure("INVALID_RELEASE", "Invalid npm response", 5);
  }
}

export async function tarball(pkg: Release, ms: number) {
  const url = registry + "-/ascope-" + pkg.version + ".tgz";
  if (
    pkg.dist?.tarball !== url ||
    typeof pkg.dist.integrity !== "string" ||
    !pkg.dist.integrity.startsWith("sha512-")
  )
    throw new Failure("INVALID_RELEASE", "Unexpected tarball location or missing integrity", 5);
  const bytes = await download(url, 8 * 1024 * 1024, ms);
  if ("sha512-" + createHash("sha512").update(bytes).digest("base64") !== pkg.dist.integrity)
    throw new Failure("INTEGRITY", "Downloaded package failed integrity check", 7);
  return bytes;
}
