"""Response models: the JSON contract between the API and the frontend."""

from datetime import date
from typing import Annotated, Literal

from fastapi import Query
from pydantic import BaseModel


class SeasonInfo(BaseModel):
    season: int
    has_playoffs: bool
    # the most games any team has played: 82 once a regular season is done
    regular_games: int
    playoff_games: int


class Team(BaseModel):
    team_id: int
    abbrev: str
    team_name: str
    city: str | None
    full_name: str


class Player(BaseModel):
    player_id: int
    player_name: str
    full_name: str
    position: str
    is_goalie: bool
    sweater_number: int | None
    # NHL.com photo for his latest season and team
    headshot_url: str | None
    current_team_id: int
    current_team_abbrev: str
    first_game_date: date
    last_game_date: date


class Game(BaseModel):
    game_id: int
    game_date: date
    home_team_abbrev: str
    away_team_abbrev: str
    home_score: int
    away_score: int
    last_period_type: str


class Shot(BaseModel):
    event_id: int
    period: int
    period_seconds: int
    shooting_team_id: int
    is_home: bool
    shooter_player_id: int
    shooter_name: str
    event_type: str
    is_goal: bool
    shot_type: str | None
    strength_state: str
    rebound_type: str
    x_norm: int
    y_norm: int
    shot_distance_ft: float
    xg: float


class SkaterSeason(BaseModel):
    player_id: int
    player_name: str
    position: str
    teams: str
    gp: int
    goals: int
    assists: int
    points: int
    toi_seconds: int
    toi_5v5_seconds: int | None
    ixg: float
    goals_above_xg: float
    points_per60: float | None
    ixg_per60: float | None
    cf_pct_5v5: float | None
    xgf_pct_5v5: float | None
    cf_pct_rel_5v5: float | None
    xgf_pct_rel_5v5: float | None
    xgf_per60_5v5: float | None
    # playmaking
    primary_assists: int
    primary_points_pct: float | None
    primary_assists_per60_5v5: float | None
    points_per60_5v5: float | None
    pp_points_per60: float | None
    pp_toi_seconds: int | None
    # defence
    ca_per60_5v5: float | None
    xga_per60_5v5: float | None
    xga_per60_rel_5v5: float | None
    pk_toi_seconds: int | None
    pk_toi_per_gp: float | None
    penalties_taken: int
    penalties_drawn: int
    penalty_diff: int
    penalty_diff_per60: float | None
    hits: int
    blocked_shots: int
    takeaways: int
    giveaways: int
    # streaks: streakiness is a runs-test z-score (0 = random order, + = bunched up);
    # null under 20 games or 5 of each result
    point_streakiness: float | None
    goal_streakiness: float | None
    point_game_pct: float | None
    longest_point_streak: int | None
    longest_point_drought: int | None
    # +5 = on a 5-game point streak, -3 = 3 games without one
    current_point_run: int | None
    longest_goal_streak: int | None
    longest_goal_drought: int | None
    multi_point_games: int | None
    # usage
    oz_faceoff_pct: float | None
    qot_xgf_pct: float | None
    qoc_xgf_pct: float | None
    # goals above average; the parts add up to impact_total
    impact_ev_offence: float | None
    impact_ev_defence: float | None
    impact_pp: float | None
    impact_pk: float | None
    impact_finishing: float
    impact_penalties: float | None
    impact_total: float | None
    # actual minus sustainable points (scoring breakdown); regular season, enough games
    points_vs_sustainable: float | None


class PlayerSeason(SkaterSeason):
    season: int
    game_type: int


class PlayerGame(BaseModel):
    game_id: int
    game_date: date
    team_abbrev: str
    opponent_abbrev: str
    is_home: bool
    team_result: str
    goals: int
    assists: int
    points: int
    shots_on_goal: int
    ixg: float
    toi_seconds: int
    cf_5v5: int | None
    ca_5v5: int | None
    xgf_5v5: float | None
    xga_5v5: float | None
    toi_5v5_seconds: int | None


class PlayerShot(BaseModel):
    game_id: int
    event_id: int
    game_date: date
    period: int
    period_seconds: int
    event_type: str
    is_goal: bool
    shot_type: str | None
    strength_state: str
    shot_zone: str
    x_norm: int
    y_norm: int
    xg: float


class ScoringBreakdown(BaseModel):
    """Why a skater has more or fewer points than a baseline (agg_skater_scoring_breakdown).
    Points exclude empty-net points (contrib_en) and games without NHL shift data."""

    baseline_type: Literal["normal", "position"]
    position_group: Literal["F", "D"]
    gp: int
    gp_all: int
    points_all: int
    prior_gp: int
    toi_5v5_minutes: float
    qualifies: bool
    actual_points: float
    baseline_points: float
    sustainable_points: float
    en_points: float
    baseline_en_points: float
    # 0 against the position average: that baseline plays his minutes
    contrib_toi: float
    # minutes per game, all situations and on the power play: his this season, and what the
    # baseline assumes (his past for 'normal'; his own, the same as now, for 'position')
    toi_per_gp_now: float
    toi_per_gp_base: float
    toi_pp_per_gp_now: float
    toi_pp_per_gp_base: float
    contrib_chances: float
    contrib_finishing: float
    # the finishing split into his shots / teammates; null when they point opposite ways
    finish_split: bool
    contrib_finish_own: float | None
    contrib_finish_tm: float | None
    finish_own_goals: float
    finish_tm_goals: float
    contrib_ipp: float
    contrib_en: float
    # the part of his own finishing / IPP beyond the regressed estimate: luck, drawn striped
    luck_finish_own: float
    luck_ipp: float


ChangeType = Literal["role", "lines", "play", "finishing", "streak", "goalie", "absence"]


class ChangeEvent(BaseModel):
    """One What Changed card (fct_change_events). before/after are in the metric's units:
    seconds (toi5), shares 0-1 (pp_share, xgf_pct, starter_share), per-60 rates, goals."""

    event_id: str
    entity_type: Literal["player", "team"]
    entity_id: int
    entity_name: str
    team_id: int
    team_abbrev: str | None
    season: int
    change_type: ChangeType
    direction: str
    metric: str
    before: float | None
    after: float | None
    rarity_pct: float | None
    first_seen: date
    last_seen: date
    ended: date | None
    state: Literal["active", "ended", "grown"]
    window_start: date | None
    score: float
    card_text: str
    merged_into: str | None
    # linemate ids and names, a goalie's id, "coincides with" phrases, the sparkline series
    detail: dict


class ChangeEventPage(ChangeEvent):
    """One change for its own page: also whether a share image was drawn for it."""

    has_card: bool


SkaterSort = Literal[
    "gp",
    "points",
    "goals",
    "assists",
    "ixg",
    "goals_above_xg",
    "points_per60",
    "ixg_per60",
    "cf_pct_5v5",
    "xgf_pct_5v5",
    "cf_pct_rel_5v5",
    "xgf_pct_rel_5v5",
    "xgf_per60_5v5",
    "primary_assists",
    "primary_points_pct",
    "primary_assists_per60_5v5",
    "points_per60_5v5",
    "pp_points_per60",
    "ca_per60_5v5",
    "xga_per60_5v5",
    "xga_per60_rel_5v5",
    "pk_toi_per_gp",
    "penalties_taken",
    "penalties_drawn",
    "penalty_diff",
    "blocked_shots",
    "takeaways",
    "giveaways",
    "point_streakiness",
    "goal_streakiness",
    "point_game_pct",
    "longest_point_streak",
    "longest_point_drought",
    "current_point_run",
    "longest_goal_drought",
    "multi_point_games",
    "oz_faceoff_pct",
    "qot_xgf_pct",
    "qoc_xgf_pct",
    "impact_total",
    "impact_ev_offence",
    "impact_ev_defence",
    "impact_pp",
    "impact_pk",
    "impact_finishing",
    "impact_penalties",
    "points_vs_sustainable",
]

GameType = Annotated[int, Query(ge=2, le=3)]


class SkaterLeaderboardPage(BaseModel):
    total: int
    rows: list[SkaterSeason]


class TeamSeason(BaseModel):
    team_id: int
    season: int
    game_type: int
    abbrev: str
    team_name: str
    gp: int
    wins: int
    losses: int
    ot_losses: int
    points: int
    point_pct: float
    goals_for: int
    goals_against: int
    goal_diff: int
    goals_for_per_game: float
    goals_against_per_game: float
    shots_for: int
    shots_against: int
    pp_goals: int
    pp_opportunities: int
    pp_pct: float | None
    pp_goals_against: int
    times_shorthanded: int
    pk_pct: float | None
    pp_toi_seconds: int
    pk_toi_seconds: int
    pp_xgf: float
    pk_xga: float
    pp_xgf_per60: float | None
    pk_xga_per60: float | None
    pp_goals_per60: float | None
    pk_goals_against_per60: float | None
    toi_5v5_seconds: int
    cf_pct_5v5: float | None
    xgf_pct_5v5: float | None
    gf_pct_5v5: float | None
    xgf_per60_5v5: float | None
    xga_per60_5v5: float | None
    pdo_5v5: float | None
    gsax: float
    sva_xgf_pct_5v5: float | None
    # goal differential breakdown: these add up to goal_diff
    gd_xg_5v5: float
    gd_xg_special: float
    gd_xg_other: float
    gd_finishing: float
    gd_goaltending: float
    gd_empty_net: int
    gd_unexplained: float


class UnitPlayer(BaseModel):
    player_id: int
    player_name: str
    position: str


class UnitSeason(BaseModel):
    """A 5v5 forward line (F) or defence pair (D), or a power-play (PP) / penalty-kill (PK) unit."""

    team_id: int
    team_abbrev: str
    unit_type: Literal["F", "D", "PP", "PK"]
    situation: Literal["5v5", "pp", "pk"]
    unit_key: str
    players: list[UnitPlayer]
    gp: int
    toi_seconds: int
    cf: int
    ca: int
    gf: int
    ga: int
    xgf: float
    xga: float
    cf_pct: float | None
    xgf_pct: float | None
    gf_pct: float | None
    xgf_per60: float | None
    xga_per60: float | None
    gf_per60: float | None
    ga_per60: float | None


Situation = Literal["all", "5v5", "pp", "pk", "other"]


class PlayerSituation(BaseModel):
    situation: Situation
    gp: int
    goals: int
    primary_assists: int
    secondary_assists: int
    points: int
    individual_fenwick: int
    ixg: float
    toi_seconds: int
    cf: int | None
    ca: int | None
    gf: int | None
    ga: int | None
    xgf: float | None
    xga: float | None
    points_per60: float | None
    goals_per60: float | None
    primary_assists_per60: float | None
    ixg_per60: float | None
    xgf_per60: float | None
    xga_per60: float | None
    ca_per60: float | None
    cf_pct: float | None
    xgf_pct: float | None


class ShotBin(BaseModel):
    x_bin: int
    y_bin: int
    shots_for: int
    shots_against: int
    league_shots: int


class TeamShotMap(BaseModel):
    bin_size_ft: int
    team_toi_5v5_seconds: int
    league_toi_5v5_seconds: int
    bins: list[ShotBin]


class TeamGame(BaseModel):
    game_id: int
    game_date: date
    opponent_team_id: int
    opponent_abbrev: str
    is_home: bool
    result: str
    last_period_type: str
    goals_for: int
    goals_against: int
    shots_for: int
    shots_against: int
    pp_goals: int
    pp_opportunities: int
    cf_5v5: int
    ca_5v5: int
    xgf_5v5: float
    xga_5v5: float


class TeamSkater(BaseModel):
    """A skater's totals in his games for one team (a traded player appears on each team)."""

    player_id: int
    full_name: str
    position: str
    gp: int
    goals: int
    assists: int
    points: int
    plus_minus: int
    toi_seconds: int
    # games with NHL shift data only; null if he has none
    xgf_pct_5v5: float | None


class TeamGoalie(BaseModel):
    player_id: int
    full_name: str
    gp: int
    starts: int
    wins: int
    losses: int
    ot_losses: int
    toi_seconds: int
    shots_against: int
    saves: int
    goals_against: int
    save_pct: float | None
    gaa: float | None
    gsax: float


class TeamRoster(BaseModel):
    forwards: list[TeamSkater]
    defence: list[TeamSkater]
    goalies: list[TeamGoalie]


class GoalieSeason(BaseModel):
    player_id: int
    player_name: str
    teams: str
    season: int
    game_type: int
    gp: int
    starts: int
    wins: int
    losses: int
    ot_losses: int
    toi_seconds: int
    shots_against: int
    saves: int
    goals_against: int
    xga: float
    save_pct: float | None
    gaa: float | None
    gsax: float
    gsax_per60: float | None
    xga_per60: float | None
    save_pct_5v5: float | None
    gsax_5v5: float
    save_pct_pk: float | None
    gsax_pk: float
    shots_against_high: int
    save_pct_low: float | None
    save_pct_med: float | None
    save_pct_high: float | None
    gsax_high: float
    quality_starts: int
    quality_start_pct: float | None
    really_bad_starts: int
    # consistency over his starts: volatility ~1 = swings as much as the shots allow, above
    # 1 = boom-or-bust; streakiness = runs-test z on GSAx > 0 starts. Null on small samples
    volatility: float | None
    gsax_streakiness: float | None
    gsax_per_start_sd: float | None


class GoalieGame(BaseModel):
    game_id: int
    game_date: date
    opponent_team_id: int
    opponent_abbrev: str
    is_home: bool
    is_starter: bool
    decision: str | None
    toi_seconds: int
    shots_against: int
    saves: int
    goals_against: int
    xga: float
    gsax: float


class PercentileStat(BaseModel):
    stat: str
    value: float | None
    # 0 = worst in the group, 1 = best (already flipped for lower-is-better stats)
    percentile: float | None
    population: int


class Percentiles(BaseModel):
    group: str
    group_size: int
    stats: list[PercentileStat]


class PlayerSearchResult(BaseModel):
    player_id: int
    player_name: str
    full_name: str
    position: str
    is_goalie: bool
    team_id: int
    team_abbrev: str
    headshot_url: str | None


class Wowy(BaseModel):
    """5v5 with or without you: a teammate, the time together, and each apart."""

    teammate_id: int
    teammate_name: str
    teammate_position: str
    toi_together_seconds: int
    xgf_pct_together: float | None
    cf_pct_together: float | None
    player_apart_seconds: int
    xgf_pct_player_apart: float | None
    teammate_apart_seconds: int
    xgf_pct_teammate_apart: float | None
