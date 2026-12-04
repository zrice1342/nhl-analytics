// Display formatting shared by every table and card. Nulls render as an en dash:
// "unknown" (e.g. games without NHL shift data) must never look like zero.
export const SEASON = 20242025
export const SEASON_LABEL = '2024–25'

const DASH = '–'

/** 0.523 -> "52.3" */
export const pct = (v: number | null) => (v === null ? DASH : (v * 100).toFixed(1))

/** 0.031 -> "+3.1" (a percentage-point difference) */
export const signedPct = (v: number | null) =>
  v === null ? DASH : `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}`

/** 4.27 -> "+4.3" */
export const signed = (v: number | null, digits = 1) =>
  v === null ? DASH : `${v > 0 ? '+' : ''}${v.toFixed(digits)}`

export const dec = (v: number | null, digits = 2) => (v === null ? DASH : v.toFixed(digits))

/** seconds -> "m:ss" */
export const toi = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

/** for/(for+against) from additive counts; null when unknown or no events */
export const shareValue = (forValue: number | null, againstValue: number | null) =>
  forValue === null || againstValue === null || forValue + againstValue === 0
    ? null
    : forValue / (forValue + againstValue)

/** shareValue as a display percentage */
export const share = (forValue: number | null, againstValue: number | null) => pct(shareValue(forValue, againstValue))

/** 0.9123 -> ".912", the way save percentage is always written */
export const svPct = (v: number | null) => (v === null ? DASH : v.toFixed(3).replace(/^0/, ''))
