"""What Changed: the feed of rare swings (feed/detect.py -> fct_change_events).

A card is shown when it isn't merged into another card for the same player that day
(merged_into is null), isn't over the per-team daily cap (capped) and hasn't been replaced
by a bigger card for the same change (state 'grown'). Merged and grown cards are
still listed on a player's own page: there every change counts.
"""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from psycopg import sql

from api.db import pool
from api.schemas import ChangeEvent, ChangeEventPage, ChangeType
from api.seasons import Season
from feed.config import CARD_DAYS

router = APIRouter(prefix="/feed", tags=["feed"])

COLUMNS = sql.SQL(", ").join(map(sql.Identifier, ChangeEvent.model_fields))


@router.get("")
def list_feed(
    season: Season,
    team_id: int | None = None,
    change_type: ChangeType | None = None,
    days: Annotated[int, Query(ge=1, le=60)] = 7,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
) -> list[ChangeEvent]:
    """Cards announced in the last `days` days of the season's games, best first
    (rarity x importance x freshness)."""
    conditions = [
        sql.SQL("season = %(season)s"),
        sql.SQL("merged_into is null"),
        sql.SQL("not capped"),
        # replaced by a newer, bigger card for the same change: show only that one
        sql.SQL("state <> 'grown'"),
        sql.SQL(
            "first_seen > (select max(last_seen) from analytics_marts.fct_change_events"
            " where season = %(season)s) - %(days)s"
        ),
    ]
    if team_id is not None:
        conditions.append(sql.SQL("team_id = %(team_id)s"))
    if change_type is not None:
        conditions.append(sql.SQL("change_type = %(change_type)s"))
    query = sql.SQL("""
        select {columns}
        from analytics_marts.fct_change_events
        where {where}
        order by score desc, event_id
        limit %(limit)s
    """).format(columns=COLUMNS, where=sql.SQL(" and ").join(conditions))
    params = {"season": season, "team_id": team_id, "change_type": change_type, "days": days,
              "limit": limit}  # fmt: skip
    with pool.connection() as conn:
        return conn.execute(query, params).fetchall()


@router.get("/events/{event_id}")
def get_event(event_id: Annotated[str, Path(max_length=80)]) -> ChangeEventPage:
    """One change. has_card: cards/build.py draws a share image for every change announced
    in the last CARD_DAYS days of its season's games (the same rule as here)."""
    query = sql.SQL("""
        select {columns},
               first_seen > (select max(last_seen) from analytics_marts.fct_change_events m
                             where m.season = e.season) - %(card_days)s as has_card
        from analytics_marts.fct_change_events e
        where event_id = %(event_id)s
    """).format(columns=COLUMNS)
    with pool.connection() as conn:
        row = conn.execute(query, {"event_id": event_id, "card_days": CARD_DAYS}).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return row


@router.get("/players/{player_id}")
def list_player_events(player_id: int, season: Season) -> list[ChangeEvent]:
    """Every change announced for a player this season, newest first (merged ones
    included): the page's chips (state 'active') and the timeline's markers."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.fct_change_events
        where entity_type = 'player' and entity_id = %s and season = %s
        order by first_seen desc, score desc
    """).format(columns=COLUMNS)
    with pool.connection() as conn:
        return conn.execute(query, (player_id, season)).fetchall()


@router.get("/teams/{team_id}")
def list_team_events(
    team_id: int, season: Season, days: Annotated[int, Query(ge=1, le=60)] = 14
) -> list[ChangeEvent]:
    """Shown cards about a team and its players from the last `days` days, best first:
    the team page's strip, and the "New" badges on its lines."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.fct_change_events
        where team_id = %(team_id)s and season = %(season)s
          and merged_into is null and not capped
          and first_seen > (select max(last_seen) from analytics_marts.fct_change_events
                            where season = %(season)s) - %(days)s
        order by score desc, event_id
    """).format(columns=COLUMNS)
    with pool.connection() as conn:
        return conn.execute(query, {"team_id": team_id, "season": season, "days": days}).fetchall()
