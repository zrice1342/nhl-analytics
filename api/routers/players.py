from fastapi import APIRouter, HTTPException
from psycopg import sql

from api.db import pool
from api.schemas import (
    GameType,
    GoalieGame,
    GoalieSeason,
    Player,
    PlayerGame,
    PlayerSeason,
    PlayerShot,
    PlayerSituation,
    UnitSeason,
)

router = APIRouter(prefix="/players", tags=["players"])


@router.get("/{player_id}")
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


@router.get("/{player_id}/games")
def list_player_games(
    player_id: int, season: int = 20242025, game_type: GameType = 2
) -> list[PlayerGame]:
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
                s.toi_seconds,
                o.cf_5v5,
                o.ca_5v5,
                o.xgf_5v5,
                o.xga_5v5,
                o.toi_5v5_seconds
            from analytics_marts.fct_skater_game_stats s
            left join analytics_marts.fct_skater_game_on_ice o
                on o.game_id = s.game_id and o.player_id = s.player_id
            join analytics_marts.dim_teams t   on t.team_id   = s.team_id
            join analytics_marts.dim_teams opp on opp.team_id = s.opponent_team_id
            where s.player_id = %s
              and s.season = %s
              and s.game_type = %s
            order by s.game_date, s.game_id
            """,
            (player_id, season, game_type),
        ).fetchall()


@router.get("/{player_id}/shots")
def list_player_shots(
    player_id: int, season: int = 20242025, game_type: GameType = 2
) -> list[PlayerShot]:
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
    player_id: int, season: int = 20242025, game_type: GameType = 2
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
    player_id: int, season: int = 20242025, game_type: GameType = 2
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
def list_goalie_games(
    player_id: int, season: int = 20242025, game_type: GameType = 2
) -> list[GoalieGame]:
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
