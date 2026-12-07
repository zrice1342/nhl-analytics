// Display formatting shared by every table and card. Nulls render as an en dash:
// "unknown" (e.g. games without NHL shift data) must never look like zero.

const DASH = '–'

/** 0.523 -> "52.3" */
export const pct = (v: number | null) => (v === null ? DASH : (v * 100).toFixed(1))

/** 0.031 -> "+3.1" (a percentage-point difference) */
export const signedPct = (v: number | null) =>
  v === null ? DASH : `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}`

/** 4.27 -> "+4.3", -4.27 -> "−4.3" (a true minus sign); a value that rounds to 0 gets none */
export const signed = (v: number | null, digits = 1) => {
  if (v === null) return DASH
  const text = Math.abs(v).toFixed(digits)
  if (Number(text) === 0) return text
  return `${v > 0 ? '+' : '−'}${text}`
}

export const dec = (v: number | null, digits = 2) => (v === null ? DASH : v.toFixed(digits))

/** seconds -> "m:ss"; round first, or 779.6 s would print as "12:60" */
export const toi = (s: number) => {
  const total = Math.round(s)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** for/(for+against) from additive counts; null when unknown or no events */
export const shareValue = (forValue: number | null, againstValue: number | null) =>
  forValue === null || againstValue === null || forValue + againstValue === 0
    ? null
    : forValue / (forValue + againstValue)

/** shareValue as a display percentage */
export const share = (forValue: number | null, againstValue: number | null) => pct(shareValue(forValue, againstValue))

/** 0.9123 -> ".912", the way save percentage is always written */
export const svPct = (v: number | null) => (v === null ? DASH : v.toFixed(3).replace(/^0/, ''))

/** a current run: +5 -> "5 straight" (point streak), -3 -> "3 without" (drought) */
export const pointRun = (n: number | null) => (n === null ? DASH : n > 0 ? `${n} straight` : `${-n} without`)
