"""Which seasons have data, and the season a request gets when it doesn't name one."""

import time
from typing import Annotated

from fastapi import Depends, HTTPException, Query

from api.db import pool

# The list only changes when the nightly pipeline adds a season, so a few minutes of
# caching saves a query on every request without showing stale seasons for long.
CACHE_SECONDS = 600
_cache: tuple[float, list[dict]] | None = None


def available_seasons() -> list[dict]:
    """Seasons with at least one finished game, newest first, with how far along each is:
    the most games any team has played (regular season / playoffs)."""
    global _cache
    now = time.monotonic()
    if _cache is None or now - _cache[0] > CACHE_SECONDS:
        with pool.connection() as conn:
            rows = conn.execute(
                """
                with team_games as (
                    select season, game_type, team_id, count(*) as games
                    from (
                        select season, game_type, home_team_id as team_id
                        from analytics_marts.dim_games
                        union all
                        select season, game_type, away_team_id
                        from analytics_marts.dim_games
                    ) t
                    group by 1, 2, 3
                )
                select
                    season,
                    bool_or(game_type = 3)                                  as has_playoffs,
                    coalesce(max(games) filter (where game_type = 2), 0)    as regular_games,
                    coalesce(max(games) filter (where game_type = 3), 0)    as playoff_games
                from team_games
                group by season
                order by season desc
                """
            ).fetchall()
        _cache = (now, rows)
    return _cache[1]


# sample-size floors are set for a full 82-game season; a season in progress scales them
FULL_SEASON_GAMES = 82


def season_progress(season: int, game_type: int) -> float:
    """1.0 for a finished regular season, 31/82 a third of the way in. Playoff floors are
    already small, so they are never scaled (1.0)."""
    if game_type != 2:
        return 1.0
    info = next((s for s in available_seasons() if s["season"] == season), None)
    if info is None:
        return 1.0
    return min(1.0, info["regular_games"] / FULL_SEASON_GAMES)


def resolve_season(
    season: Annotated[
        int | None, Query(description="e.g. 20242025; defaults to the latest season")
    ] = None,
) -> int:
    if season is not None:
        return season
    seasons = available_seasons()
    if not seasons:
        raise HTTPException(status_code=503, detail="No season data loaded")
    return seasons[0]["season"]


# use as `season: Season` in a route: an int, never None
Season = Annotated[int, Depends(resolve_season)]
