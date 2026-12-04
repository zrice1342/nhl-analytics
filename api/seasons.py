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
    """Seasons with at least one finished game, newest first."""
    global _cache
    now = time.monotonic()
    if _cache is None or now - _cache[0] > CACHE_SECONDS:
        with pool.connection() as conn:
            rows = conn.execute(
                """
                select season, bool_or(game_type = 3) as has_playoffs
                from analytics_marts.dim_games
                group by season
                order by season desc
                """
            ).fetchall()
        _cache = (now, rows)
    return _cache[1]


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
