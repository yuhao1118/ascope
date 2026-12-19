// Limit results in the renderer so CDP never copies the entire log. Encode numbers that JSON cannot represent.
export function bounded(value: unknown, message = "Narrow fields or reduce --limit") {
  const json = JSON.stringify(value, (_, v) =>
    typeof v === "number" && !Number.isFinite(v) ? { nonFinite: String(v) } : v,
  );
  return new TextEncoder().encode(json).length > 2 ** 20 ? { error: "TOO_LARGE", message } : JSON.parse(json);
}
