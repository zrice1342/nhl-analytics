export type SkaterSort =
  | 'points' | 'goals' | 'assists' | 'ixg' | 'goals_above_xg'
  | 'points_per60' | 'ixg_per60'
  | 'cf_pct_5v5' | 'xgf_pct_5v5' | 'cf_pct_rel_5v5' | 'xgf_pct_rel_5v5' | 'xgf_per60_5v5'
export type GameType = 2 | 3

export interface SkaterSeason {
  player_id: number
  player_name: string
  position: string
  teams: string
  gp: number
  goals: number
  assists: number
  points: number
  toi_seconds: number
  toi_5v5_seconds: number | null
  ixg: number
  goals_above_xg: number
  points_per60: number | null
  ixg_per60: number | null
  cf_pct_5v5: number | null
  xgf_pct_5v5: number | null
  cf_pct_rel_5v5: number | null
  xgf_pct_rel_5v5: number | null
  xgf_per60_5v5: number | null
}

export interface PlayerSeason extends SkaterSeason {
  season: number
  game_type: GameType
}

export interface SkaterLeaderboardPage {
  total: number
  rows: SkaterSeason[]
}

export type SortOrder = 'asc' | 'desc'

export interface Player {
  player_id: number
  player_name: string
  position: string
  is_goalie: boolean
  sweater_number: number | null
  current_team_id: number
  current_team_abbrev: string
  first_game_date: string
  last_game_date: string
}

export interface PlayerGame {
  game_id: number
  game_date: string
  team_abbrev: string
  opponent_abbrev: string
  is_home: boolean
  team_result: 'W' | 'L' | 'OTL'
  goals: number
  assists: number
  points: number
  shots_on_goal: number
  toi_seconds: number
  cf_5v5: number | null
  ca_5v5: number | null
  xgf_5v5: number | null
  xga_5v5: number | null
  toi_5v5_seconds: number | null
}

export type ShotZone =
  | 'low_slot' | 'high_slot' | 'left_circle' | 'right_circle'
  | 'left_point' | 'center_point' | 'right_point' | 'behind_net' | 'outside_oz'

export interface PlayerShot {
  game_id: number
  event_id: number
  game_date: string
  period: number
  period_seconds: number
  event_type: string
  is_goal: boolean
  shot_type: string | null
  strength_state: string
  shot_zone: ShotZone
  x_norm: number
  y_norm: number
  xg: number
}
