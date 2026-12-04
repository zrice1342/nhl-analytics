from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from psycopg import sql

from api.db import pool
from api.schemas import GameType, Team, TeamGame, TeamRoster, TeamSeason, TeamShotMap, UnitSeason

router = APIRouter(prefix="/teams", tags=["teams"])

UNIT_COLUMNS = sql.SQL(", ").join(map(sql.Identifier, UnitSeason.model_fields))


def _require_team(conn, team_id: int) -> dict:
    team = conn.execute(
        "select team_id, abbrev, team_name, city, full_name"
        " from analytics_marts.dim_teams where team_id = %s",
        (team_id,),
    ).fetchone()
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found")
    return team


@router.get("")
def list_teams() -> list[Team]:
    with pool.connection() as conn:
        return conn.execute(
            "select team_id, abbrev, team_name, city, full_name"
            " from analytics_marts.dim_teams order by abbrev"
        ).fetchall()


@router.get("/{team_id}")
def get_team(team_id: int) -> Team:
    with pool.connection() as conn:
        return _require_team(conn, team_id)


@router.get("/{team_id}/seasons")
def list_team_seasons(team_id: int) -> list[TeamSeason]:
    """Season totals, one row per (season, game_type) the team played."""
    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_team_season
        where team_id = %s
        order by season, game_type
    """).format(columns=sql.SQL(", ").join(map(sql.Identifier, TeamSeason.model_fields)))

    with pool.connection() as conn:
        _require_team(conn, team_id)
        return conn.execute(query, (team_id,)).fetchall()


@router.get("/{team_id}/games")
def list_team_games(
    team_id: int, season: int = 20242025, game_type: GameType = 2
) -> list[TeamGame]:
    """One row per game, oldest first. Scores are the official final (a shootout win counts 1 goal)."""
    with pool.connection() as conn:
        _require_team(conn, team_id)
        return conn.execute(
            """
            select
                t.game_id,
                t.game_date,
                t.opponent_team_id,
                opp.abbrev          as opponent_abbrev,
                t.is_home,
                t.result,
                t.last_period_type,
                t.goals_for,
                t.goals_against,
                t.shots_for,
                t.shots_against,
                t.pp_goals,
                s.pp_opportunities,
                s.cf_5v5,
                s.ca_5v5,
                s.xgf_5v5,
                s.xga_5v5
            from analytics_marts.fct_team_game_stats t
            join analytics_marts.fct_team_game_situational s
                on s.game_id = t.game_id and s.team_id = t.team_id
            join analytics_marts.dim_teams opp on opp.team_id = t.opponent_team_id
            where t.team_id = %s
              and t.season = %s
              and t.game_type = %s
            order by t.game_date, t.game_id
            """,
            (team_id, season, game_type),
        ).fetchall()


@router.get("/{team_id}/players")
def team_roster(team_id: int, season: int = 20242025, game_type: GameType = 2) -> TeamRoster:
    """Everyone who played for the team, split into forwards, defence and goalies.

    Totals cover only games for THIS team, so a traded player shows his part of the
    season on each of his teams (the season tables combine teams instead).
    """
    params = {"team_id": team_id, "season": season, "game_type": game_type}
    with pool.connection() as conn:
        _require_team(conn, team_id)
        skaters = conn.execute(
            """
            with box as (
                select
                    player_id,
                    count(*)            as gp,
                    sum(goals)          as goals,
                    sum(assists)        as assists,
                    sum(points)         as points,
                    sum(plus_minus)     as plus_minus,
                    sum(toi_seconds)    as toi_seconds
                from analytics_marts.fct_skater_game_stats
                where team_id = %(team_id)s and season = %(season)s and game_type = %(game_type)s
                group by 1
            ),
            on_ice as (
                select player_id, sum(xgf_5v5) as xgf, sum(xga_5v5) as xga
                from analytics_marts.fct_skater_game_on_ice
                where team_id = %(team_id)s and season = %(season)s and game_type = %(game_type)s
                group by 1
            )
            select
                b.player_id,
                p.full_name,
                p.position,
                b.gp,
                b.goals,
                b.assists,
                b.points,
                b.plus_minus,
                b.toi_seconds,
                (o.xgf / nullif(o.xgf + o.xga, 0))::float   as xgf_pct_5v5
            from box b
            join analytics_marts.dim_players p on p.player_id = b.player_id
            left join on_ice o on o.player_id = b.player_id
            order by b.points desc, b.goals desc, b.gp desc, p.full_name
            """,
            params,
        ).fetchall()
        goalies = conn.execute(
            """
            with box as (
                select
                    player_id,
                    count(*)                                as gp,
                    count(*) filter (where is_starter)      as starts,
                    count(*) filter (where decision = 'W')  as wins,
                    count(*) filter (where decision = 'L')  as losses,
                    count(*) filter (where decision = 'O')  as ot_losses,
                    sum(toi_seconds)                        as toi_seconds,
                    sum(shots_against)                      as shots_against,
                    sum(saves)                              as saves,
                    sum(goals_against)                      as goals_against
                from analytics_marts.fct_goalie_game_stats
                where team_id = %(team_id)s and season = %(season)s and game_type = %(game_type)s
                  and played
                group by 1
            ),
            xg as (
                -- same GSAx as the goalie pages: xGA - GA on unblocked shots he faced
                select x.player_id, sum(x.xga) - sum(x.goals_against) as gsax
                from analytics_marts.fct_goalie_game_xg x
                join analytics_marts.dim_games g on g.game_id = x.game_id
                where x.team_id = %(team_id)s and g.season = %(season)s and g.game_type = %(game_type)s
                group by 1
            )
            select
                b.*,
                p.full_name,
                (b.saves::float / nullif(b.shots_against, 0))                as save_pct,
                (3600.0 * b.goals_against / nullif(b.toi_seconds, 0))::float as gaa,
                coalesce(x.gsax, 0)::float                                  as gsax
            from box b
            join analytics_marts.dim_players p on p.player_id = b.player_id
            left join xg x on x.player_id = b.player_id
            order by b.gp desc, b.toi_seconds desc
            """,
            params,
        ).fetchall()

    return TeamRoster(
        forwards=[s for s in skaters if s["position"] != "D"],
        defence=[s for s in skaters if s["position"] == "D"],
        goalies=goalies,
    )


@router.get("/{team_id}/lines")
def list_team_lines(
    team_id: int,
    season: int = 20242025,
    game_type: GameType = 2,
    unit_type: Literal["F", "D", "PP", "PK"] | None = None,
    min_toi_minutes: Annotated[int, Query(ge=0)] = 0,
) -> list[UnitSeason]:
    """5v5 lines (F) and pairs (D), power-play (PP) and penalty-kill (PK) units, most-used first."""
    conditions = [
        sql.SQL("team_id = %s"),
        sql.SQL("season = %s"),
        sql.SQL("game_type = %s"),
        sql.SQL("toi_seconds >= %s"),
    ]
    params: list = [team_id, season, game_type, min_toi_minutes * 60]
    if unit_type is not None:
        conditions.append(sql.SQL("unit_type = %s"))
        params.append(unit_type)

    query = sql.SQL("""
        select {columns}
        from analytics_marts.agg_unit_season
        where {where}
        order by toi_seconds desc, unit_key
    """).format(columns=UNIT_COLUMNS, where=sql.SQL(" and ").join(conditions))

    with pool.connection() as conn:
        _require_team(conn, team_id)
        return conn.execute(query, params).fetchall()


@router.get("/{team_id}/shot-map")
def team_shot_map(team_id: int, season: int = 20242025, game_type: GameType = 2) -> TeamShotMap:
    """5v5 unblocked shot counts per 5 ft bin, for/against this team and league-wide.

    Counts plus TOI (not rates) so the client can smooth first, then divide:
    league rate per team = league_shots / league_toi, since every shot has one shooting team.
    """
    with pool.connection() as conn:
        _require_team(conn, team_id)
        toi = conn.execute(
            """
            select
                coalesce(sum(toi_5v5_seconds) filter (where team_id = %s), 0) as team_toi,
                coalesce(sum(toi_5v5_seconds), 0)                             as league_toi
            from analytics_marts.agg_team_season
            where season = %s and game_type = %s
            """,
            (team_id, season, game_type),
        ).fetchone()
        bins = conn.execute(
            """
            with league as (
                select x_bin, y_bin, sum(shots_for) as league_shots
                from analytics_marts.agg_team_shot_bins
                where season = %(season)s and game_type = %(game_type)s
                group by 1, 2
            ),
            team as (
                select x_bin, y_bin, shots_for, shots_against
                from analytics_marts.agg_team_shot_bins
                where team_id = %(team_id)s and season = %(season)s and game_type = %(game_type)s
            )
            select
                l.x_bin,
                l.y_bin,
                coalesce(t.shots_for, 0)        as shots_for,
                coalesce(t.shots_against, 0)    as shots_against,
                l.league_shots
            from league l
            left join team t on t.x_bin = l.x_bin and t.y_bin = l.y_bin
            order by l.x_bin, l.y_bin
            """,
            {"team_id": team_id, "season": season, "game_type": game_type},
        ).fetchall()

    return {
        "bin_size_ft": 5,
        "team_toi_5v5_seconds": toi["team_toi"],
        "league_toi_5v5_seconds": toi["league_toi"],
        "bins": bins,
    }
