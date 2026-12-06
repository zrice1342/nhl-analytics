// Team colours and logos, keyed by abbreviation. `color` is the team's main colour, used
// for bands and chips; `accent` is a second colour bright enough to read on the site's
// dark navy header (for teams whose main colour is itself navy or black).

interface TeamColors {
  color: string
  accent: string
}

export const TEAM_COLORS: Record<string, TeamColors> = {
  ANA: { color: '#F47A38', accent: '#F47A38' },
  BOS: { color: '#FFB81C', accent: '#FFB81C' },
  BUF: { color: '#003087', accent: '#FFB81C' },
  CGY: { color: '#C8102E', accent: '#F1BE48' },
  CAR: { color: '#CC0000', accent: '#E35454' },
  CHI: { color: '#CF0A2C', accent: '#E8506A' },
  COL: { color: '#6F263D', accent: '#4F9BD9' },
  CBJ: { color: '#002654', accent: '#CE1126' },
  DAL: { color: '#006847', accent: '#3FBF8F' },
  DET: { color: '#CE1126', accent: '#E8506A' },
  EDM: { color: '#041E42', accent: '#FF4C00' },
  FLA: { color: '#C8102E', accent: '#B9975B' },
  LAK: { color: '#111111', accent: '#A2AAAD' },
  MIN: { color: '#154734', accent: '#DDCBA4' },
  MTL: { color: '#AF1E2D', accent: '#E8506A' },
  NSH: { color: '#FFB81C', accent: '#FFB81C' },
  NJD: { color: '#CE1126', accent: '#E8506A' },
  NYI: { color: '#00539B', accent: '#F47D30' },
  NYR: { color: '#0038A8', accent: '#5B8DEF' },
  OTT: { color: '#DA1A32', accent: '#B79257' },
  PHI: { color: '#F74902', accent: '#F74902' },
  PIT: { color: '#FCB514', accent: '#FCB514' },
  SJS: { color: '#006D75', accent: '#2BB3BD' },
  SEA: { color: '#001628', accent: '#99D9D9' },
  STL: { color: '#002F87', accent: '#FCB514' },
  TBL: { color: '#002868', accent: '#5B8DEF' },
  TOR: { color: '#00205B', accent: '#5B8DEF' },
  UTA: { color: '#010101', accent: '#6CACE4' },
  VAN: { color: '#00205B', accent: '#00843D' },
  VGK: { color: '#B4975A', accent: '#B4975A' },
  WSH: { color: '#C8102E', accent: '#E8506A' },
  WPG: { color: '#041E42', accent: '#7BAFD4' },
}

const FALLBACK: TeamColors = { color: '#334155', accent: '#38bdf8' }

export const teamColors = (abbrev: string | undefined): TeamColors =>
  (abbrev && TEAM_COLORS[abbrev]) || FALLBACK

/**
 * NHL.com's team logo. `dark` is the version drawn for dark backgrounds (e.g. the Kings'
 * black logo turns white), used in the navy header.
 */
export const logoUrl = (abbrev: string, dark = false) =>
  `https://assets.nhle.com/logos/nhl/svg/${abbrev}_${dark ? 'dark' : 'light'}.svg`
