"""Publish the API's tables from the warehouse to Neon.

dbt builds everything in the warehouse (local Docker, or a throwaway Postgres in CI). Neon
only serves the website, so it gets just the tables the API reads - copied into a side
schema, checked, then swapped in for analytics_marts in one transaction. The site never
sees a half-copied table: until the swap commits it reads the old ones, after it the new.

    uv run python -m ingest.publish            # copy, check, swap
    uv run python -m ingest.publish --no-swap  # copy and check only; live tables untouched
"""

import argparse
import os

import psycopg
from dotenv import load_dotenv
from psycopg import sql

load_dotenv()

WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@127.0.0.1:5433/warehouse")
NEON_URL = os.environ["DATABASE_URL"]

LIVE = "analytics_marts"
NEXT = "analytics_marts_next"
API_ROLE = "api_reader"

# every table the API reads (grep "analytics_marts\." in api/); nothing else goes to Neon
SERVING_TABLES = [
    "agg_goalie_season",
    "agg_skater_pair_5v5",
    "agg_skater_scoring_breakdown",
    "agg_skater_season",
    "agg_skater_season_situation",
    "agg_team_season",
    "agg_team_shot_bins",
    "agg_unit_season",
    "dim_games",
    "dim_players",
    "dim_teams",
    "fct_change_events",
    "fct_goalie_game_stats",
    "fct_goalie_game_xg",
    "fct_shots_xg",
    "fct_skater_game_on_ice",
    "fct_skater_game_stats",
    "fct_team_game_situational",
    "fct_team_game_stats",
]


def columns(conn: psycopg.Connection, table: str) -> list[tuple[str, str]]:
    """(name, type) of each column, in order, e.g. ("xg", "double precision")."""
    return conn.execute(
        """
        select a.attname, format_type(a.atttypid, a.atttypmod)
        from pg_attribute a
        where a.attrelid = %s::regclass and a.attnum > 0 and not a.attisdropped
        order by a.attnum
        """,
        (f"{LIVE}.{table}",),
    ).fetchall()


def copy_table(src: psycopg.Connection, dst: psycopg.Connection, table: str) -> int:
    cols = columns(src, table)
    dst.execute(
        sql.SQL("create table {} ({})").format(
            sql.Identifier(NEXT, table),
            sql.SQL(", ").join(
                sql.SQL("{} {}").format(sql.Identifier(name), sql.SQL(type_))
                for name, type_ in cols
            ),
        )
    )
    # stream rows straight from one database's COPY into the other's, in Postgres's binary
    # format: no Python objects per row, and types arrive exactly as they left
    copy_out = sql.SQL("copy {} to stdout (format binary)").format(sql.Identifier(LIVE, table))
    copy_in = sql.SQL("copy {} from stdin (format binary)").format(sql.Identifier(NEXT, table))
    with src.cursor().copy(copy_out) as out, dst.cursor().copy(copy_in) as into:
        for chunk in out:
            into.write(chunk)

    count = sql.SQL("select count(*) from {}")
    expected = src.execute(count.format(sql.Identifier(LIVE, table))).fetchone()[0]
    copied = dst.execute(count.format(sql.Identifier(NEXT, table))).fetchone()[0]
    if copied != expected:
        raise RuntimeError(f"{table}: copied {copied} rows, warehouse has {expected}")
    return copied


def publish(swap: bool) -> None:
    with (
        psycopg.connect(WAREHOUSE_URL) as src,
        psycopg.connect(NEON_URL, autocommit=True) as dst,
    ):
        # leftovers from an earlier run that failed part-way
        dst.execute(sql.SQL("drop schema if exists {} cascade").format(sql.Identifier(NEXT)))
        dst.execute(sql.SQL("create schema {}").format(sql.Identifier(NEXT)))

        for table in SERVING_TABLES:
            print(f"{table}: {copy_table(src, dst, table):,} rows")

        dst.execute(
            sql.SQL("grant usage on schema {schema} to {role}; ").format(
                schema=sql.Identifier(NEXT), role=sql.Identifier(API_ROLE)
            )
            + sql.SQL("grant select on all tables in schema {schema} to {role}").format(
                schema=sql.Identifier(NEXT), role=sql.Identifier(API_ROLE)
            )
        )

        if not swap:
            print(f"--no-swap: new tables left in {NEXT}; the site still reads {LIVE}")
            return

        with dst.transaction():
            # the swap needs a brief exclusive lock; give up rather than queue behind a
            # long API query (and block every request queued behind us)
            dst.execute("set local lock_timeout = '10s'")
            dst.execute(sql.SQL("drop schema if exists {} cascade").format(sql.Identifier(LIVE)))
            dst.execute(
                sql.SQL("alter schema {} rename to {}").format(
                    sql.Identifier(NEXT), sql.Identifier(LIVE)
                )
            )
        print(f"swapped: {LIVE} now holds the new tables")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Publish the API's tables to Neon.")
    parser.add_argument("--no-swap", action="store_true", help="copy and check only")
    publish(swap=not parser.parse_args().no_swap)
