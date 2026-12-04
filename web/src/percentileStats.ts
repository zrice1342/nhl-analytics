// Display info for the stats /players/{id}/percentiles ranks. The API decides what is
// ranked and in which direction; this only says how to label and format each stat.
import { dec, pct, signed, svPct, toi } from './format'
import { GLOSSARY } from './glossary'

export interface PercentileStatInfo {
  label: string
  group: string
  description: string
  format: (v: number) => string
}

export const PERCENTILE_STATS: Record<string, PercentileStatInfo> = {
  // skaters
  impact_total: { label: 'Goals above average', group: 'Value', description: GLOSSARY.impactTotal, format: (v) => signed(v) },
  points_per60_5v5: { label: '5v5 points/60', group: 'Offence', description: GLOSSARY.pointsPer60_5v5, format: (v) => dec(v) },
  primary_assists_per60_5v5: { label: '5v5 A1/60', group: 'Offence', description: GLOSSARY.a1Per60, format: (v) => dec(v) },
  ixg_per60: { label: 'ixG/60', group: 'Offence', description: GLOSSARY.sitIxgPer60, format: (v) => dec(v) },
  goals_above_xg: { label: 'Finishing (G − xG)', group: 'Offence', description: GLOSSARY.goalsAboveXg, format: (v) => signed(v) },
  pp_points_per60: { label: 'PP points/60', group: 'Offence', description: GLOSSARY.ppPointsPer60, format: (v) => dec(v) },
  xgf_pct_5v5: { label: 'xGF%', group: '5v5 impact', description: GLOSSARY.playerXgf, format: (v) => pct(v) },
  xgf_pct_rel_5v5: { label: 'xGF% rel', group: '5v5 impact', description: GLOSSARY.playerXgfRel, format: (v) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}` },
  xgf_per60_5v5: { label: 'xGF/60', group: '5v5 impact', description: GLOSSARY.onIceXgfPer60_5v5, format: (v) => dec(v) },
  xga_per60_5v5: { label: 'xGA/60', group: 'Defence', description: GLOSSARY.xgaPer60_5v5, format: (v) => dec(v) },
  xga_per60_rel_5v5: { label: 'xGA/60 rel', group: 'Defence', description: GLOSSARY.xgaPer60Rel, format: (v) => signed(v, 2) },
  ca_per60_5v5: { label: 'CA/60', group: 'Defence', description: GLOSSARY.caPer60_5v5, format: (v) => dec(v, 1) },
  penalty_diff_per60: { label: 'Penalty +/- per 60', group: 'Defence', description: GLOSSARY.penaltyDiff, format: (v) => signed(v, 2) },
  pk_toi_per_gp: { label: 'PK TOI/GP', group: 'Defence', description: GLOSSARY.pkToiPerGp, format: (v) => toi(v) },

  // goalies
  gsax: { label: 'GSAx', group: 'Shot stopping', description: GLOSSARY.gsax, format: (v) => signed(v) },
  gsax_per60: { label: 'GSAx/60', group: 'Shot stopping', description: GLOSSARY.gsaxPer60, format: (v) => signed(v, 2) },
  save_pct: { label: 'SV%', group: 'Shot stopping', description: GLOSSARY.savePct, format: (v) => svPct(v) },
  gaa: { label: 'GAA', group: 'Shot stopping', description: GLOSSARY.gaa, format: (v) => dec(v) },
  save_pct_5v5: { label: '5v5 SV%', group: 'By situation', description: GLOSSARY.savePct5v5, format: (v) => svPct(v) },
  save_pct_high: { label: 'High-danger SV%', group: 'By situation', description: GLOSSARY.savePctHigh, format: (v) => svPct(v) },
  save_pct_pk: { label: 'PK SV%', group: 'By situation', description: GLOSSARY.savePctPk, format: (v) => svPct(v) },
  quality_start_pct: { label: 'Quality start %', group: 'By situation', description: GLOSSARY.qualityStarts, format: (v) => pct(v) },
}

// Diverging scale: red (bottom) -> grey (middle) -> blue (top). The bar's length already
// carries the value; colour only reinforces good vs bad, and the number is always printed.
const RED = [217, 59, 60]
const GREY = [176, 182, 191]
const BLUE = [27, 100, 190]

export function percentileColor(p: number): string {
  const [from, to, t] = p < 0.5 ? [RED, GREY, p / 0.5] : [GREY, BLUE, (p - 0.5) / 0.5]
  const c = from.map((v, i) => Math.round(v + (to[i] - v) * t))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}
