"""What each share card shows, read from the warehouse after dbt build.

Cards cover the newest season's regular season (the season the site opens on). Every
query returns plain dicts in a fixed order, so the cards come out the same every run.
"""

import psycopg
from psycopg.rows import dict_row

# a goalie card needs this many games (the Goalies page's Min GP option)
GOALIE_MIN_GP = 10


def current_season(conn) -> tuple[int, object]:
    """(season, as-of date): the newest regular season and its last final game."""
    row = conn.execute(
        """
        select season, max(game_date) as as_of
        from analytics_marts.dim_games
        where game_type = 2
        group by season
        order by season desc
        limit 1
        """
    ).fetchone()
    return row["season"], row["as_of"]


def ranks(rows: list[dict], key: str, id_key: str) -> dict:
    """1 = highest value; ties share the better rank."""
    ordered = sorted(rows, key=lambda r: -(r[key] or 0))
    out, prev, prev_rank = {}, None, 0
    for i, r in enumerate(ordered, start=1):
        v = r[key] or 0
        rank = prev_rank if v == prev else i
        out[r[id_key]] = rank
        prev, prev_rank = v, rank
    return out


def teams(conn, season: int, as_of) -> list[dict]:
    rows = conn.execute(
        """
        select team_id, abbrev, gp, goal_diff::float as goal_diff, gd_xg_5v5, gd_xg_special,
               gd_xg_other, gd_finishing, gd_goaltending, gd_empty_net::float as gd_empty_net,
               gd_unexplained
        from analytics_marts.agg_team_season
        where season = %s and game_type = 2
        order by team_id
        """,
        (season,),
    ).fetchall()
    keys = ["gd_xg_5v5", "gd_xg_special", "gd_xg_other", "gd_finishing", "gd_goaltending",
            "gd_empty_net", "goal_diff"]  # fmt: skip
    by_key = {k: ranks(rows, k, "team_id") for k in keys}
    for r in rows:
        r.update(season=season, as_of=as_of, ranks={k: by_key[k][r["team_id"]] for k in keys})
    return rows


def goalies(conn, season: int, as_of) -> list[dict]:
    rows = conn.execute(
        """
        select g.player_id, p.full_name as name, t.abbrev, p.headshot_url,
               g.gp, g.starts, g.wins, g.losses, g.ot_losses, g.gsax, g.xga_per60,
               g.gsax_low, g.gsax_med, g.gsax_high,
               g.fenwick_against_low as fa_low, g.fenwick_against_med as fa_med,
               g.fenwick_against_high as fa_high,
               g.quality_starts, g.quality_start_pct, g.really_bad_starts
        from analytics_marts.agg_goalie_season g
        join analytics_marts.dim_players p using (player_id)
        join analytics_marts.dim_teams t on t.team_id = p.current_team_id
        where g.season = %s and g.game_type = 2 and g.gp >= %s
        order by g.player_id
        """,
        (season, GOALIE_MIN_GP),
    ).fetchall()
    starts = conn.execute(
        """
        select player_id, gsax, is_really_bad_start
        from analytics_marts.fct_goalie_starts
        where season = %s and game_type = 2
        order by player_id, game_date, game_id
        """,
        (season,),
    ).fetchall()
    by_player: dict[int, list] = {}
    for s in starts:
        by_player.setdefault(s["player_id"], []).append((s["gsax"], s["is_really_bad_start"]))

    gsax_rank = ranks(rows, "gsax", "player_id")
    xga_rank = ranks(rows, "xga_per60", "player_id")  # 1 = most expected goals against
    qs = sorted(r["quality_start_pct"] or 0 for r in rows)
    n = len(rows)
    lo, hi = (qs[int(n * 0.1)], qs[int(n * 0.9) - 1]) if n >= 10 else (-1, 2)
    for r in rows:
        q = r["quality_start_pct"] or 0
        r.update(
            season=season,
            as_of=as_of,
            n_goalies=n,
            gsax_rank=gsax_rank[r["player_id"]],
            xga_rank=xga_rank[r["player_id"]],
            # top or bottom 10% of goalies in quality-start rate: the headline says so
            qs_extreme=r["starts"] > 0 and (q >= hi or q <= lo),
            start_list=by_player.get(r["player_id"], []),
        )
    return rows


def players(conn, season: int, as_of) -> list[dict]:
    """Skaters who qualify for the scoring breakdown: one row per baseline he qualifies
    for. The page shows his own normal first when he has one, else his position's
    average; that row is his main card (card_id "{id}"). A player with both also gets
    card_id "{id}-position", what the page's "Position avg" toggle shows."""
    rows = conn.execute(
        """
        select b.player_id, p.full_name as name, p.position, t.abbrev, p.headshot_url, b.*
        from analytics_marts.agg_skater_scoring_breakdown b
        join analytics_marts.dim_players p using (player_id)
        join analytics_marts.dim_teams t on t.team_id = p.current_team_id
        where b.season = %s and b.qualifies
        order by b.player_id, (b.baseline_type = 'normal') desc
        """,
        (season,),
    ).fetchall()
    out, seen = [], set()
    for r in rows:
        main = r["player_id"] not in seen
        seen.add(r["player_id"])
        out.append(
            {
                "player_id": r["player_id"],
                "card_id": str(r["player_id"]) if main else f"{r['player_id']}-position",
                "main": main,
                "name": r["name"],
                "position": r["position"],
                "abbrev": r["abbrev"],
                "headshot_url": r["headshot_url"],
                "season": season,
                "as_of": as_of,
                "breakdown": r,
            }
        )
    return out


def events(conn, season: int) -> list[dict]:
    """What Changed events announced in the last CARD_DAYS days of the season's games
    (the API's has_card uses the same rule), merged and capped ones included: each has
    its own page."""
    from feed.config import CARD_DAYS

    return conn.execute(
        """
        select e.event_id, e.entity_type, e.entity_name, e.team_abbrev, e.season,
               e.change_type, e.direction, e.metric, e.before, e.after, e.rarity_pct,
               e.first_seen, e.window_start, e.card_text, e.detail, p.headshot_url
        from analytics_marts.fct_change_events e
        left join analytics_marts.dim_players p
            on e.entity_type = 'player' and p.player_id = e.entity_id
        where e.season = %(season)s
          and e.first_seen > (select max(last_seen) from analytics_marts.fct_change_events
                              where season = %(season)s) - %(days)s
        order by e.event_id
        """,
        {"season": season, "days": CARD_DAYS},
    ).fetchall()


def connect(url: str):
    return psycopg.connect(url, row_factory=dict_row)
