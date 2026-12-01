from contextlib import asynccontextmanager

from fastapi import FastAPI
from pydantic import BaseModel

from api.db import pool

from datetime import date

from fastapi import FastAPI, HTTPException

from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from psycopg import sql



@asynccontextmanager
async def lifespan(app: FastAPI):
    pool.open()
    yield
    pool.close()


app = FastAPI(title="NHL Analytics API", lifespan=lifespan)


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


SkaterSort = Literal[
    "points", "goals", "assists", "ixg", "goals_above_xg",
    "points_per60", "ixg_per60",
    "cf_pct_5v5", "xgf_pct_5v5", "cf_pct_rel_5v5", "xgf_pct_rel_5v5", "xgf_per60_5v5",
]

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


@app.get("/games/{game_id}/shots")
def game_shots(game_id: int) -> list[Shot]:
    with pool.connection() as conn:
        game = conn.execute(
            "select 1 from analytics_marts.fct_team_game_stats where game_id = %s limit 1",
            (game_id,),
        ).fetchone()
        if game is None:
            raise HTTPException(status_code=404, detail="Game not found")

        return conn.execute(
            """
            select
                s.event_id,
                s.period,
                s.period_seconds,
                s.shooting_team_id,
                s.is_home,
                s.shooter_player_id,
                p.player_name as shooter_name,
                s.event_type,
                s.is_goal,
                s.shot_type,
                s.strength_state,
                s.rebound_type,
                s.x_norm,
                s.y_norm,
                s.shot_distance_ft,
                s.xg
            from analytics_marts.fct_shots_xg s
            join analytics_marts.dim_players p on p.player_id = s.shooter_player_id
            where s.game_id = %s
              and s.is_fenwick
            order by s.period, s.period_seconds, s.event_id
            """,
            (game_id,),
        ).fetchall()


@app.get("/health")
def health() -> dict:
    with pool.connection() as conn:
        conn.execute("select 1")
    return {"status": "ok"}


@app.get("/teams")
def list_teams() -> list[Team]:
    with pool.connection() as conn:
        return conn.execute(
            "select team_id, abbrev, team_name from analytics_marts.dim_teams order by abbrev"
        ).fetchall()


@app.get("/players/{player_id}")
def get_player(player_id: int) -> Player:
    with pool.connection() as conn:
        row = conn.execute(
            """
            select
                p.player_id,
                p.player_name,
                p.position,
                p.is_goalie,
                p.sweater_number,
                p.current_team_id,
                t.abbrev as current_team_abbrev,
                p.first_game_date,
                p.last_game_date
            from analytics_marts.dim_players p
            join analytics_marts.dim_teams t on t.team_id = p.current_team_id
            where p.player_id = %s
            """,
            (player_id,),
        ).fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail="Player not found")
    return row

@app.get("/leaderboards/skaters")
def skater_leaderboard(
    season: int = 20242025,
    game_type: int = 2,
    position: Literal["F", "D"] | None = None,
    min_toi_5v5_minutes: int = Query(0, ge=0),
    sort: SkaterSort = "points",
    limit: int = Query(50, ge=1, le=200),
) -> list[SkaterSeason]:
    conditions = [
        sql.SQL("season = %s"),
        sql.SQL("game_type = %s"),
        sql.SQL("coalesce(toi_5v5_seconds, 0) >= %s"),
    ]
    params: list = [season, game_type, min_toi_5v5_minutes * 60]

    if position is not None:
        conditions.append(sql.SQL("is_forward = %s"))
        params.append(position == "F")

    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_skater_season
        where {where}
        order by {sort} desc nulls last, player_id
        limit %s
    """).format(
        columns=sql.SQL(", ").join(map(sql.Identifier, SkaterSeason.model_fields)),
        where=sql.SQL(" and ").join(conditions),
        sort=sql.Identifier(sort),
    )
    params.append(limit)

    with pool.connection() as conn:
        return conn.execute(query, params).fetchall()
