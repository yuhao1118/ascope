// 在页面内限制返回体大小，避免经 CDP 复制整份日志。显式编码 JSON 不支持的数值。
export function bounded(value: unknown, message = "Narrow fields or reduce --limit") {
  const json = JSON.stringify(value, (_, v) =>
    typeof v === "number" && !Number.isFinite(v) ? { nonFinite: String(v) } : v,
  );
  return new TextEncoder().encode(json).length > 2 ** 20 ? { error: "TOO_LARGE", message } : JSON.parse(json);
}
