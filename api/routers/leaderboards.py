from typing import Annotated, Literal

from fastapi import APIRouter, Query
from psycopg import sql

from api.db import pool
from api.schemas import GameType, SkaterLeaderboardPage, SkaterSeason, SkaterSort

router = APIRouter(prefix="/leaderboards", tags=["leaderboards"])


@router.get("/skaters")
def skater_leaderboard(
    season: int = 20242025,
    game_type: GameType = 2,
    position: Literal["F", "D"] | None = None,
    min_toi_5v5_minutes: Annotated[int, Query(ge=0)] = 0,
    sort: SkaterSort = "points",
    order: Literal["asc", "desc"] = "desc",
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> SkaterLeaderboardPage:
    conditions = [
        sql.SQL("season = %s"),
        sql.SQL("game_type = %s"),
        sql.SQL("coalesce(toi_5v5_seconds, 0) >= %s"),
    ]
    params: list = [season, game_type, min_toi_5v5_minutes * 60]

    if position is not None:
        conditions.append(sql.SQL("is_forward = %s"))
        params.append(position == "F")

    where = sql.SQL(" and ").join(conditions)

    count_query = sql.SQL(
        "select count(*) as total from analytics_marts.agg_skater_season where {where}"
    ).format(where=where)

    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_skater_season
        where {where}
        order by {sort} {order} nulls last, player_id
        limit %s offset %s
    """).format(
        columns=sql.SQL(", ").join(map(sql.Identifier, SkaterSeason.model_fields)),
        where=where,
        sort=sql.Identifier(sort),
        order=sql.SQL(order),
    )

    with pool.connection() as conn:
        total = conn.execute(count_query, params).fetchone()["total"]
        rows = conn.execute(query, [*params, limit, offset]).fetchall()
    return {"total": total, "rows": rows}
