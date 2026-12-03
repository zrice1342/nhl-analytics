from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from psycopg import sql

from api.db import pool
from api.schemas import Game, Shot

router = APIRouter(prefix="/games", tags=["games"])


@router.get("")
def list_games(
    game_date: Annotated[date | None, Query(alias="date")] = None,
    team: str | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[Game]:
    conditions = [sql.SQL("true")]
    params: list = []

    if game_date is not None:
        conditions.append(sql.SQL("game_date = %s"))
        params.append(game_date)
    if team is not None:
        conditions.append(sql.SQL("%s in (home_team_abbrev, away_team_abbrev)"))
        params.append(team.upper())

    query = sql.SQL("""
        select {columns}
        from analytics_marts.dim_games
        where {where}
        order by game_date desc, game_id
        limit %s
    """).format(
        columns=sql.SQL(", ").join(map(sql.Identifier, Game.model_fields)),
        where=sql.SQL(" and ").join(conditions),
    )
    params.append(limit)

    with pool.connection() as conn:
        return conn.execute(query, params).fetchall()


@router.get("/{game_id}/shots")
def game_shots(game_id: int) -> list[Shot]:
    with pool.connection() as conn:
        game = conn.execute(
            "select 1 from analytics_marts.dim_games where game_id = %s",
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
