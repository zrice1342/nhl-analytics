from typing import Annotated, Literal

from fastapi import APIRouter, Query
from psycopg import sql

from api.db import pool
from api.schemas import GameType, SkaterSeason, SkaterSort

router = APIRouter(prefix="/leaderboards", tags=["leaderboards"])


@router.get("/skaters")
def skater_leaderboard(
    season: int = 20242025,
    game_type: GameType = 2,
    position: Literal["F", "D"] | None = None,
    min_toi_5v5_minutes: Annotated[int, Query(ge=0)] = 0,
    sort: SkaterSort = "points",
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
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
