"""Percentile ranks of one player's season stats against comparable players.

Each stat is ranked separately with percent_rank(): 0 = worst in the group, 1 = best,
whatever the stat's direction (xGA/60 is ranked lowest-first). A stat can carry its own
sample floor, e.g. PP P/60 only for players with real power-play time; below it the value
is treated as unknown rather than ranked.
"""

from dataclasses import dataclass

from psycopg import sql


@dataclass(frozen=True)
class Stat:
    column: str
    higher_is_better: bool = True
    # (column, minimum) that must hold for the stat to be ranked, e.g. ("pp_toi_seconds", 3000)
    floor: tuple[str, float] | None = None


def player_percentiles(
    conn,
    *,
    table: str,
    stats: list[Stat],
    player_id: int,
    season: int,
    game_type: int,
    group_column: str | None,
    eligible_column: str,
    eligible_min: float,
    floor_scale: float = 1.0,
) -> dict | None:
    """Rank the player within his group (same season, game type and group_column value).

    The group is everyone at or above eligible_min in eligible_column, plus the player
    himself, so a player under the cut-off still sees where he would rank.
    Returns None when the player has no row for that season and game type.
    """

    def value_expr(stat: Stat) -> sql.Composable:
        column = sql.SQL("p.{}::float").format(sql.Identifier(stat.column))
        if stat.floor is None:
            return column
        floor_column, minimum = stat.floor
        return sql.SQL("case when p.{} >= {} then {} end").format(
            sql.Identifier(floor_column), sql.Literal(minimum * floor_scale), column
        )

    values = sql.SQL(", ").join(
        sql.SQL("({}, {}, {}, {})").format(
            sql.Literal(i), sql.Literal(s.column), value_expr(s), sql.Literal(s.higher_is_better)
        )
        for i, s in enumerate(stats)
    )
    same_group = (
        sql.SQL("and t.{col} = me.{col}").format(col=sql.Identifier(group_column))
        if group_column
        else sql.SQL("")
    )

    query = sql.SQL("""
        with me as (
            select * from analytics_marts.{table}
            where player_id = %(player_id)s and season = %(season)s and game_type = %(game_type)s
        ),
        pop as (
            select t.*
            from analytics_marts.{table} t, me
            where t.season = me.season
              and t.game_type = me.game_type
              {same_group}
              and (t.{eligible} >= %(eligible_min)s or t.player_id = me.player_id)
        ),
        long as (
            select p.player_id, v.ord, v.stat, v.value, v.higher
            from pop p
            cross join lateral (values {values}) as v(ord, stat, value, higher)
            where v.value is not null
        ),
        ranked as (
            select
                *,
                percent_rank() over (
                    partition by stat order by case when higher then value else -value end
                )                                       as percentile,
                count(*) over (partition by stat)       as population
            from long
        )
        select
            (select count(*) from pop)                  as group_size,
            (select count(*) from me)                   as found,
            r.stat, r.value, r.percentile, r.population
        from (select 1) one
        left join ranked r on r.player_id = %(player_id)s
        order by r.ord
    """).format(
        table=sql.Identifier(table),
        same_group=same_group,
        eligible=sql.Identifier(eligible_column),
        values=values,
    )

    rows = conn.execute(
        query,
        {
            "player_id": player_id,
            "season": season,
            "game_type": game_type,
            "eligible_min": eligible_min,
        },
    ).fetchall()
    if not rows or rows[0]["found"] == 0:
        return None

    ranked = {r["stat"]: r for r in rows if r["stat"] is not None}
    return {
        # the group without the player himself when he is under the cut-off
        "group_size": rows[0]["group_size"],
        "stats": [
            {
                "stat": s.column,
                "value": ranked[s.column]["value"] if s.column in ranked else None,
                "percentile": ranked[s.column]["percentile"] if s.column in ranked else None,
                "population": ranked[s.column]["population"] if s.column in ranked else 0,
            }
            for s in stats
        ],
    }
