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
