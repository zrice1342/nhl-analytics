from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from psycopg import sql

from api.db import pool
from api.percentiles import Stat, player_percentiles
from api.schemas import (
    GameType,
    GoalieGame,
    GoalieSeason,
    Percentiles,
    Player,
    PlayerGame,
    PlayerSearchResult,
    PlayerSeason,
    PlayerShot,
    PlayerSituation,
    ScoringBreakdown,
    UnitSeason,
    Wowy,
)
from api.seasons import Season, season_progress

router = APIRouter(prefix="/players", tags=["players"])


@router.get("/search")
def search_players(
    q: Annotated[str, Query(min_length=2, max_length=50)],
) -> list[PlayerSearchResult]:
    """Skaters and goalies whose full or short name contains q (case-insensitive).

    Names starting with q (first, last or full name) rank first, then the most recently
    active, so "connor" lists the Connors before someone with "connor" inside a name.
    """
    # escape LIKE wildcards so "%" or "_" in the input match literally
    escaped = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    with pool.connection() as conn:
        return conn.execute(
            """
            select
                p.player_id,
                p.player_name,
                p.full_name,
                p.position,
                p.is_goalie,
                p.current_team_id   as team_id,
                t.abbrev            as team_abbrev,
                p.headshot_url
            from analytics_marts.dim_players p
            join analytics_marts.dim_teams t on t.team_id = p.current_team_id
            where p.full_name ilike %(contains)s or p.player_name ilike %(contains)s
            order by
                (p.first_name ilike %(prefix)s or p.last_name ilike %(prefix)s
                    or p.full_name ilike %(prefix)s) desc,
                p.last_game_date desc,
                p.full_name
            limit 10
            """,
            {"contains": f"%{escaped}%", "prefix": f"{escaped}%"},
        ).fetchall()


@router.get("/{player_id}")
def get_player(player_id: int) -> Player:
    with pool.connection() as conn:
        row = conn.execute(
            """
            select
                p.player_id,
                p.player_name,
                p.full_name,
                p.position,
                p.is_goalie,
                p.sweater_number,
                p.headshot_url,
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


@router.get("/{player_id}/games")
def list_player_games(player_id: int, season: Season, game_type: GameType = 2) -> list[PlayerGame]:
    with pool.connection() as conn:
        exists = conn.execute(
            "select 1 from analytics_marts.dim_players where player_id = %s",
            (player_id,),
        ).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Player not found")

        return conn.execute(
            """
            select
                s.game_id,
                s.game_date,
                t.abbrev            as team_abbrev,
                opp.abbrev          as opponent_abbrev,
                s.is_home,
                s.team_result,
                s.goals,
                s.assists,
                s.points,
                s.shots_on_goal,
                coalesce(x.ixg, 0)  as ixg,
                s.toi_seconds,
                o.cf_5v5,
                o.ca_5v5,
                o.xgf_5v5,
                o.xga_5v5,
                o.toi_5v5_seconds
            from analytics_marts.fct_skater_game_stats s
            left join analytics_marts.fct_skater_game_on_ice o
                on o.game_id = s.game_id and o.player_id = s.player_id
            -- his expected goals per game, for the goals-vs-ixG trend
            left join (
                select game_id, sum(xg) as ixg
                from analytics_marts.fct_shots_xg
                where shooter_player_id = %s and season = %s and game_type = %s
                group by game_id
            ) x on x.game_id = s.game_id
            join analytics_marts.dim_teams t   on t.team_id   = s.team_id
            join analytics_marts.dim_teams opp on opp.team_id = s.opponent_team_id
            where s.player_id = %s
              and s.season = %s
              and s.game_type = %s
            order by s.game_date, s.game_id
            """,
            (player_id, season, game_type, player_id, season, game_type),
        ).fetchall()


@router.get("/{player_id}/shots")
def list_player_shots(player_id: int, season: Season, game_type: GameType = 2) -> list[PlayerShot]:
    with pool.connection() as conn:
        exists = conn.execute(
            "select 1 from analytics_marts.dim_players where player_id = %s",
            (player_id,),
        ).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Player not found")

        return conn.execute(
            """
        select
            game_id,
            event_id,
            game_date,
            period,
            period_seconds,
            event_type,
            is_goal,
            shot_type,
            strength_state,
            shot_zone,
            x_norm,
            y_norm,
            xg
        from analytics_marts.fct_shots_xg
        where shooter_player_id = %s
        and season = %s
        and game_type = %s
        and is_fenwick
        order by game_date, game_id, period, period_seconds
            """,
            (player_id, season, game_type),
        ).fetchall()


@router.get("/{player_id}/seasons")
def list_player_seasons(player_id: int) -> list[PlayerSeason]:
    """Season totals, one row per (season, game_type) the player appeared in."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_skater_season
        where player_id = %s
        order by season, game_type
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, PlayerSeason.model_fields)))

    with pool.connection() as conn:
        exists = conn.execute(
            "select 1 from analytics_marts.dim_players where player_id = %s",
            (player_id,),
        ).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Player not found")

        return conn.execute(query, (player_id,)).fetchall()


@router.get("/{player_id}/linemates")
def list_player_linemates(
    player_id: int, season: Season, game_type: GameType = 2
) -> list[UnitSeason]:
    """The 5v5 lines (forwards) or pairs (defence) this player was part of, most-used first."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_unit_season
        where %s = any(player_ids)
          and season = %s
          and game_type = %s
          and unit_type in ('F', 'D')
        order by toi_seconds desc, unit_key
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, UnitSeason.model_fields)))

    with pool.connection() as conn:
        exists = conn.execute(
            "select 1 from analytics_marts.dim_players where player_id = %s",
            (player_id,),
        ).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Player not found")

        return conn.execute(query, (player_id, season, game_type)).fetchall()


@router.get("/{player_id}/situations")
def list_player_situations(
    player_id: int, season: Season, game_type: GameType = 2
) -> list[PlayerSituation]:
    """Season stats split by situation: all, 5v5, power play, penalty kill, other."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_skater_season_situation
        where player_id = %s
          and season = %s
          and game_type = %s
        order by array_position(array['all', '5v5', 'pp', 'pk', 'other'], situation)
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, PlayerSituation.model_fields)))

    with pool.connection() as conn:
        exists = conn.execute(
            "select 1 from analytics_marts.dim_players where player_id = %s",
            (player_id,),
        ).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Player not found")

        return conn.execute(query, (player_id, season, game_type)).fetchall()


@router.get("/{player_id}/breakdown")
def list_scoring_breakdown(player_id: int, season: Season) -> list[ScoringBreakdown]:
    """Regular-season scoring breakdown vs each available baseline ('normal' needs his
    two previous seasons; 'position' always exists). Empty for a player without shift
    data this season; check qualifies before showing it."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_skater_scoring_breakdown
        where player_id = %s and season = %s
        order by baseline_type
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, ScoringBreakdown.model_fields)))
    with pool.connection() as conn:
        _require_player(conn, player_id)
        return conn.execute(query, (player_id, season)).fetchall()


def _require_player(conn, player_id: int) -> None:
    exists = conn.execute(
        "select 1 from analytics_marts.dim_players where player_id = %s", (player_id,)
    ).fetchone()
    if exists is None:
        raise HTTPException(status_code=404, detail="Player not found")


@router.get("/{player_id}/goalie-seasons")
def list_goalie_seasons(player_id: int) -> list[GoalieSeason]:
    """Goaltending season totals; empty for skaters."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_goalie_season
        where player_id = %s
        order by season, game_type
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, GoalieSeason.model_fields)))

    with pool.connection() as conn:
        _require_player(conn, player_id)
        return conn.execute(query, (player_id,)).fetchall()


@router.get("/{player_id}/goalie-games")
def list_goalie_games(player_id: int, season: Season, game_type: GameType = 2) -> list[GoalieGame]:
    """One row per game he played in net, oldest first."""
    with pool.connection() as conn:
        _require_player(conn, player_id)
        return conn.execute(
            """
            with xg as (
                select game_id, player_id, sum(xga) as xga, sum(goals_against) as goals_against
                from analytics_marts.fct_goalie_game_xg
                where player_id = %(player_id)s
                group by 1, 2
            )
            select
                g.game_id,
                g.game_date,
                g.opponent_team_id,
                opp.abbrev                                          as opponent_abbrev,
                g.is_home,
                g.is_starter,
                g.decision,
                g.toi_seconds,
                g.shots_against,
                g.saves,
                g.goals_against,
                coalesce(x.xga, 0)                                  as xga,
                coalesce(x.xga, 0) - coalesce(x.goals_against, 0)   as gsax
            from analytics_marts.fct_goalie_game_stats g
            join analytics_marts.dim_teams opp on opp.team_id = g.opponent_team_id
            left join xg x on x.game_id = g.game_id and x.player_id = g.player_id
            where g.player_id = %(player_id)s
              and g.season = %(season)s
              and g.game_type = %(game_type)s
              and g.played
            order by g.game_date, g.game_id
            """,
            {"player_id": player_id, "season": season, "game_type": game_type},
        ).fetchall()


# what "comparable" means: regular season vs playoffs need very different sample sizes
SKATER_MIN_TOI_5V5 = {2: 500 * 60, 3: 60 * 60}
GOALIE_MIN_GP = {2: 20, 3: 5}
PLAYOFF_FLOOR_SCALE = 0.2

SKATER_PERCENTILE_STATS = [
    # value
    Stat("impact_total"),
    # offence
    Stat("points_per60_5v5"),
    Stat("primary_assists_per60_5v5"),
    Stat("ixg_per60"),
    Stat("goals_above_xg"),
    Stat("pp_points_per60", floor=("pp_toi_seconds", 50 * 60)),
    # 5v5 on-ice
    Stat("xgf_pct_5v5"),
    Stat("xgf_pct_rel_5v5"),
    Stat("xgf_per60_5v5"),
    # defence
    Stat("xga_per60_5v5", higher_is_better=False),
    Stat("xga_per60_rel_5v5", higher_is_better=False),
    Stat("ca_per60_5v5", higher_is_better=False),
    Stat("penalty_diff_per60"),
    Stat("pk_toi_per_gp"),
]

GOALIE_PERCENTILE_STATS = [
    Stat("gsax"),
    Stat("gsax_per60"),
    Stat("save_pct"),
    Stat("save_pct_5v5"),
    Stat("save_pct_high"),
    Stat("save_pct_pk"),
    Stat("quality_start_pct", floor=("starts", 10)),
    Stat("gaa", higher_is_better=False),
]


@router.get("/{player_id}/percentiles")
def get_percentiles(player_id: int, season: Season, game_type: GameType = 2) -> Percentiles:
    """Where the player ranks among his position group this season (skaters or goalies)."""
    # a season in progress gets proportionally smaller floors, or nobody qualifies
    progress = season_progress(season, game_type)
    floor_scale = (1 if game_type == 2 else PLAYOFF_FLOOR_SCALE) * progress
    with pool.connection() as conn:
        player = conn.execute(
            "select position, is_goalie from analytics_marts.dim_players where player_id = %s",
            (player_id,),
        ).fetchone()
        if player is None:
            raise HTTPException(status_code=404, detail="Player not found")

        if player["is_goalie"]:
            min_gp = max(1, round(GOALIE_MIN_GP[game_type] * progress))
            result = player_percentiles(
                conn,
                table="agg_goalie_season",
                stats=GOALIE_PERCENTILE_STATS,
                player_id=player_id,
                season=season,
                game_type=game_type,
                group_column=None,
                eligible_column="gp",
                eligible_min=min_gp,
                floor_scale=floor_scale,
            )
            group = f"goalies with {min_gp}+ games"
        else:
            # whole 10-minute steps, so the label reads "190+" rather than "187+"
            min_toi = max(600, round(SKATER_MIN_TOI_5V5[game_type] * progress / 600) * 600)
            result = player_percentiles(
                conn,
                table="agg_skater_season",
                stats=SKATER_PERCENTILE_STATS,
                player_id=player_id,
                season=season,
                game_type=game_type,
                group_column="is_forward",
                eligible_column="toi_5v5_seconds",
                eligible_min=min_toi,
                floor_scale=floor_scale,
            )
            position = "defencemen" if player["position"] == "D" else "forwards"
            group = f"{position} with {min_toi // 60}+ 5v5 minutes"

    if result is None:
        raise HTTPException(status_code=404, detail="No games for that season and game type")
    return {"group": group, **result}


WOWY_MIN_TOGETHER = {2: 50 * 60, 3: 10 * 60}


@router.get("/{player_id}/wowy")
def list_wowy(player_id: int, season: Season, game_type: GameType = 2) -> list[Wowy]:
    """Each regular 5v5 teammate: results together, him without them, them without him."""
    with pool.connection() as conn:
        _require_player(conn, player_id)
        return conn.execute(
            """
            select
                t.teammate_id,
                d.player_name                                               as teammate_name,
                d.position                                                  as teammate_position,
                t.toi_seconds                                               as toi_together_seconds,
                t.xgf / nullif(t.xgf + t.xga, 0)                            as xgf_pct_together,
                t.cf::float / nullif(t.cf + t.ca, 0)                        as cf_pct_together,
                me.toi_seconds - t.toi_seconds                              as player_apart_seconds,
                (me.xgf - t.xgf) / nullif(me.xgf - t.xgf + me.xga - t.xga, 0) as xgf_pct_player_apart,
                tm.toi_seconds - t.toi_seconds                              as teammate_apart_seconds,
                (tm.xgf - t.xgf) / nullif(tm.xgf - t.xgf + tm.xga - t.xga, 0) as xgf_pct_teammate_apart
            from analytics_marts.agg_skater_pair_5v5 t
            -- each player paired with himself = his own totals for that team
            join analytics_marts.agg_skater_pair_5v5 me
                on  me.team_id = t.team_id and me.season = t.season and me.game_type = t.game_type
                and me.player_id = t.player_id and me.teammate_id = t.player_id
            join analytics_marts.agg_skater_pair_5v5 tm
                on  tm.team_id = t.team_id and tm.season = t.season and tm.game_type = t.game_type
                and tm.player_id = t.teammate_id and tm.teammate_id = t.teammate_id
            join analytics_marts.dim_players d on d.player_id = t.teammate_id
            where t.player_id = %(player_id)s
              and t.teammate_id <> t.player_id
              and t.season = %(season)s
              and t.game_type = %(game_type)s
              and t.toi_seconds >= %(min_toi)s
            order by t.toi_seconds desc, t.teammate_id
            """,
            {
                "player_id": player_id,
                "season": season,
                "game_type": game_type,
                "min_toi": WOWY_MIN_TOGETHER[game_type],
            },
        ).fetchall()
