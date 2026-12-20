// Lower bounds include equal timestamps. Upper bounds skip every sample at that time.
export function timestampBound(times: readonly number[], time: number, side: "lower" | "upper") {
  let lo = 0,
    hi = times.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (times[mid] < time || (side === "upper" && times[mid] === time)) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
