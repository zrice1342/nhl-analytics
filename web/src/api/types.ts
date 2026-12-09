export type SkaterSort =
  | 'gp' | 'points' | 'goals' | 'assists' | 'ixg' | 'goals_above_xg'
  | 'points_per60' | 'ixg_per60'
  | 'cf_pct_5v5' | 'xgf_pct_5v5' | 'cf_pct_rel_5v5' | 'xgf_pct_rel_5v5' | 'xgf_per60_5v5'
  | 'primary_assists' | 'primary_points_pct' | 'primary_assists_per60_5v5' | 'points_per60_5v5' | 'pp_points_per60'
  | 'ca_per60_5v5' | 'xga_per60_5v5' | 'xga_per60_rel_5v5' | 'pk_toi_per_gp'
  | 'penalties_taken' | 'penalties_drawn' | 'penalty_diff' | 'blocked_shots' | 'takeaways' | 'giveaways'
  | 'point_streakiness' | 'goal_streakiness' | 'point_game_pct' | 'longest_point_streak'
  | 'longest_point_drought' | 'current_point_run' | 'longest_goal_drought' | 'multi_point_games'
  | 'oz_faceoff_pct' | 'qot_xgf_pct' | 'qoc_xgf_pct'
  | 'impact_total' | 'impact_ev_offence' | 'impact_ev_defence' | 'impact_pp' | 'impact_pk'
  | 'impact_finishing' | 'impact_penalties' | 'points_vs_sustainable'
export type GameType = 2 | 3

/** what a page shows: one season, regular season (2) or playoffs (3) */
export interface Scope {
  season: number
  gameType: GameType
}

export interface SeasonInfo {
  season: number
  has_playoffs: boolean
  /** the most games any team has played: 82 once a regular season is done */
  regular_games: number
  playoff_games: number
}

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
  // playmaking
  primary_assists: number
  primary_points_pct: number | null
  primary_assists_per60_5v5: number | null
  points_per60_5v5: number | null
  pp_points_per60: number | null
  pp_toi_seconds: number | null
  // defence
  ca_per60_5v5: number | null
  xga_per60_5v5: number | null
  xga_per60_rel_5v5: number | null
  pk_toi_seconds: number | null
  pk_toi_per_gp: number | null
  penalties_taken: number
  penalties_drawn: number
  penalty_diff: number
  penalty_diff_per60: number | null
  hits: number
  blocked_shots: number
  takeaways: number
  giveaways: number
  // streaks: streakiness is a runs-test z-score (0 = random order, + = bunched up);
  // null under 20 games or 5 of each result
  point_streakiness: number | null
  goal_streakiness: number | null
  point_game_pct: number | null
  longest_point_streak: number | null
  longest_point_drought: number | null
  /** +5 = on a 5-game point streak, -3 = 3 games without a point */
  current_point_run: number | null
  longest_goal_streak: number | null
  longest_goal_drought: number | null
  multi_point_games: number | null
  // usage
  oz_faceoff_pct: number | null
  qot_xgf_pct: number | null
  qoc_xgf_pct: number | null
  // goals above average; the parts add up to impact_total
  impact_ev_offence: number | null
  impact_ev_defence: number | null
  impact_pp: number | null
  impact_pk: number | null
  impact_finishing: number
  impact_penalties: number | null
  impact_total: number | null
  // actual minus sustainable points (scoring breakdown); regular season, enough games
  points_vs_sustainable: number | null
}

/** why a skater has more or fewer points than a baseline (GET /players/{id}/breakdown) */
export interface ScoringBreakdown {
  baseline_type: 'normal' | 'position'
  position_group: 'F' | 'D'
  /** games with NHL shift data: the breakdown covers these */
  gp: number
  gp_all: number
  points_all: number
  prior_gp: number
  toi_5v5_minutes: number
  qualifies: boolean
  /** points excluding empty-net points */
  actual_points: number
  baseline_points: number
  sustainable_points: number
  en_points: number
  baseline_en_points: number
  /** 0 against the position average: that baseline plays his minutes */
  contrib_toi: number
  /** minutes per game, all situations and on the PP: his this season, and what the baseline assumes */
  toi_per_gp_now: number
  toi_per_gp_base: number
  toi_pp_per_gp_now: number
  toi_pp_per_gp_base: number
  contrib_chances: number
  contrib_finishing: number
  /** false when his finishing and his teammates' point opposite ways: show the net only */
  finish_split: boolean
  contrib_finish_own: number | null
  contrib_finish_tm: number | null
  /** goals vs the baseline finishing rate on his shots / teammates' shots */
  finish_own_goals: number
  finish_tm_goals: number
  contrib_ipp: number
  contrib_en: number
  /** the part of his own finishing / IPP beyond the regressed estimate: luck (striped) */
  luck_finish_own: number
  luck_ipp: number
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
  full_name: string
  position: string
  is_goalie: boolean
  sweater_number: number | null
  /** NHL.com photo for his latest season and team */
  headshot_url: string | null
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
  /** expected goals from his own shots this game */
  ixg: number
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

export interface Team {
  team_id: number
  abbrev: string
  team_name: string
  city: string | null
  /** "Toronto Maple Leafs" */
  full_name: string
}

export interface TeamSeason {
  team_id: number
  season: number
  game_type: GameType
  abbrev: string
  team_name: string
  gp: number
  wins: number
  losses: number
  ot_losses: number
  points: number
  point_pct: number
  goals_for: number
  goals_against: number
  goal_diff: number
  goals_for_per_game: number
  goals_against_per_game: number
  shots_for: number
  shots_against: number
  pp_goals: number
  pp_opportunities: number
  pp_pct: number | null
  pp_goals_against: number
  times_shorthanded: number
  pk_pct: number | null
  pp_toi_seconds: number
  pk_toi_seconds: number
  pp_xgf: number
  pk_xga: number
  pp_xgf_per60: number | null
  pk_xga_per60: number | null
  pp_goals_per60: number | null
  pk_goals_against_per60: number | null
  toi_5v5_seconds: number
  cf_pct_5v5: number | null
  xgf_pct_5v5: number | null
  gf_pct_5v5: number | null
  xgf_per60_5v5: number | null
  xga_per60_5v5: number | null
  pdo_5v5: number | null
  gsax: number
  sva_xgf_pct_5v5: number | null
  /** goal differential breakdown: these add up to goal_diff */
  gd_xg_5v5: number
  gd_xg_special: number
  gd_xg_other: number
  gd_finishing: number
  gd_goaltending: number
  gd_empty_net: number
  gd_unexplained: number
}

export interface UnitPlayer {
  player_id: number
  player_name: string
  position: string
}

export interface UnitSeason {
  team_id: number
  team_abbrev: string
  unit_type: 'F' | 'D' | 'PP' | 'PK'
  situation: '5v5' | 'pp' | 'pk'
  unit_key: string
  players: UnitPlayer[]
  gp: number
  toi_seconds: number
  cf: number
  ca: number
  gf: number
  ga: number
  xgf: number
  xga: number
  cf_pct: number | null
  xgf_pct: number | null
  gf_pct: number | null
  xgf_per60: number | null
  xga_per60: number | null
  gf_per60: number | null
  ga_per60: number | null
}

export type Situation = 'all' | '5v5' | 'pp' | 'pk' | 'other'

export interface PlayerSituation {
  situation: Situation
  gp: number
  goals: number
  primary_assists: number
  secondary_assists: number
  points: number
  individual_fenwick: number
  ixg: number
  toi_seconds: number
  cf: number | null
  ca: number | null
  gf: number | null
  ga: number | null
  xgf: number | null
  xga: number | null
  points_per60: number | null
  goals_per60: number | null
  primary_assists_per60: number | null
  ixg_per60: number | null
  xgf_per60: number | null
  xga_per60: number | null
  ca_per60: number | null
  cf_pct: number | null
  xgf_pct: number | null
}

export interface ShotBin {
  x_bin: number
  y_bin: number
  shots_for: number
  shots_against: number
  league_shots: number
}

export interface TeamShotMap {
  bin_size_ft: number
  team_toi_5v5_seconds: number
  league_toi_5v5_seconds: number
  bins: ShotBin[]
}

export interface TeamGame {
  game_id: number
  game_date: string
  opponent_team_id: number
  opponent_abbrev: string
  is_home: boolean
  result: 'W' | 'L' | 'OTL'
  last_period_type: string
  goals_for: number
  goals_against: number
  shots_for: number
  shots_against: number
  pp_goals: number
  pp_opportunities: number
  cf_5v5: number
  ca_5v5: number
  xgf_5v5: number
  xga_5v5: number
}

/** a player's totals in his games for one team */
export interface TeamSkater {
  player_id: number
  full_name: string
  position: string
  gp: number
  goals: number
  assists: number
  points: number
  plus_minus: number
  toi_seconds: number
  xgf_pct_5v5: number | null
}

export interface TeamGoalie {
  player_id: number
  full_name: string
  gp: number
  starts: number
  wins: number
  losses: number
  ot_losses: number
  toi_seconds: number
  shots_against: number
  saves: number
  goals_against: number
  save_pct: number | null
  gaa: number | null
  gsax: number
}

export interface TeamRoster {
  forwards: TeamSkater[]
  defence: TeamSkater[]
  goalies: TeamGoalie[]
}

export interface GoalieSeason {
  player_id: number
  player_name: string
  teams: string
  season: number
  game_type: GameType
  gp: number
  starts: number
  wins: number
  losses: number
  ot_losses: number
  toi_seconds: number
  shots_against: number
  saves: number
  goals_against: number
  xga: number
  save_pct: number | null
  gaa: number | null
  gsax: number
  gsax_per60: number | null
  xga_per60: number | null
  save_pct_5v5: number | null
  gsax_5v5: number
  save_pct_pk: number | null
  gsax_pk: number
  shots_against_high: number
  save_pct_low: number | null
  save_pct_med: number | null
  save_pct_high: number | null
  gsax_high: number
  quality_starts: number
  quality_start_pct: number | null
  really_bad_starts: number
  // consistency over his starts (null on small samples): volatility ~1 = swings as much as
  // the shots allow, above 1 = boom-or-bust; streakiness = runs-test z on GSAx > 0 starts
  volatility: number | null
  gsax_streakiness: number | null
  /** standard deviation of GSAx from start to start, in goals */
  gsax_per_start_sd: number | null
}

export interface GoalieGame {
  game_id: number
  game_date: string
  opponent_team_id: number
  opponent_abbrev: string
  is_home: boolean
  is_starter: boolean
  /** W, L, O (overtime/shootout loss), or null when he got no decision */
  decision: string | null
  toi_seconds: number
  shots_against: number
  saves: number
  goals_against: number
  xga: number
  gsax: number
}

export interface PercentileStat {
  stat: string
  value: number | null
  /** 0 = worst in the group, 1 = best; already flipped for lower-is-better stats */
  percentile: number | null
  population: number
}

export interface Percentiles {
  group: string
  group_size: number
  stats: PercentileStat[]
}

export interface PlayerSearchResult {
  player_id: number
  player_name: string
  full_name: string
  position: string
  is_goalie: boolean
  team_id: number
  team_abbrev: string
  headshot_url: string | null
}

export interface Wowy {
  teammate_id: number
  teammate_name: string
  teammate_position: string
  toi_together_seconds: number
  xgf_pct_together: number | null
  cf_pct_together: number | null
  player_apart_seconds: number
  xgf_pct_player_apart: number | null
  teammate_apart_seconds: number
  xgf_pct_teammate_apart: number | null
}

export type ChangeType = 'role' | 'lines' | 'play' | 'finishing' | 'streak' | 'goalie' | 'absence'

/** one What Changed card (GET /feed, /feed/events/{id}, /feed/players/{id}, /feed/teams/{id}) */
export interface ChangeEvent {
  event_id: string
  entity_type: 'player' | 'team'
  entity_id: number
  entity_name: string
  team_id: number
  team_abbrev: string | null
  season: number
  change_type: ChangeType
  /** up / down / new / better / worse / hot / cold / out ... */
  direction: string
  /** toi5 (seconds), pp_share, xgf_pct, xgf60, xga60, finishing, points, gsax10, starter_share, lines, games_missed */
  metric: string
  before: number | null
  after: number | null
  /** percentile of this swing among past 10-game swings of similar players */
  rarity_pct: number | null
  first_seen: string
  last_seen: string
  ended: string | null
  state: 'active' | 'ended' | 'grown'
  /** first game of the recent window */
  window_start: string | null
  score: number
  card_text: string
  /** set when this change is shown inside another card about the same player that day */
  merged_into: string | null
  detail: {
    /** [date, trailing-10 value] per game: the sparkline */
    series?: [string, number][]
    coincides?: string[]
    coincides_ids?: string[]
    lines_now?: number[]
    lines_before?: number[]
    lines_now_names?: string[]
    lines_before_names?: string[]
    usual_starter?: number
    other_starter?: number
  }
}

/** GET /feed/events/{id}: also whether a share image was drawn for it */
export interface ChangeEventPage extends ChangeEvent {
  has_card: boolean
}
