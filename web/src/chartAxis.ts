// Helpers for scatter charts: which points to always label, and even axes.

/** keys of the n highest and n lowest points on each axis: the ones always labelled */
export function extremes<T>(items: T[], key: (t: T) => string | number, xs: (t: T) => number, ys: (t: T) => number, n = 5) {
  const out = new Set<string | number>()
  for (const v of [xs, ys]) {
    const sorted = [...items].sort((a, b) => v(a) - v(b))
    for (const t of [...sorted.slice(0, n), ...sorted.slice(-n)]) out.add(key(t))
  }
  return out
}

/** an even axis: a domain on round numbers covering [min, max] and its ticks */
export function niceAxis(min: number, max: number, count = 5) {
  const rough = (max - min) / Math.max(count - 1, 1)
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1e-9)))
  const unit = rough / power
  const step = (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * power
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let t = lo; t <= hi + step / 1000; t += step) ticks.push(Number(t.toFixed(6)))
  // one number format: as many decimals as the step has, at least one ("3.0", not "3")
  const digits = Math.max(1, (String(Number(step.toFixed(6))).split('.')[1] ?? '').length)
  return { domain: [lo, hi] as [number, number], ticks, format: (v: number) => v.toFixed(digits) }
}
