"""Response models: the JSON contract between the API and the frontend."""

from datetime import date
from typing import Annotated, Literal

from fastapi import Query
from pydantic import BaseModel


class Team(BaseModel):
    team_id: int
    abbrev: str
    team_name: str


class Player(BaseModel):
    player_id: int
    player_name: str
    position: str
    is_goalie: bool
    sweater_number: int | None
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
