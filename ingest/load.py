import json
import os
from collections.abc import Callable
from datetime import date, datetime
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from psycopg import sql
from psycopg.types.json import Jsonb

load_dotenv()

RAW = Path(__file__).resolve().parent.parent / "raw"

INSERT = sql.SQL("""
    insert into {table} ({key}, payload, source_url, http_status, response_bytes, fetched_at)
    values (%s, %s, %s, %s, %s, %s)
    on conflict ({key}, fetched_at) do nothing
""")

SOURCES = [
    ("score", "score_date", date.fromisoformat),
    ("boxscore", "game_id", int),
    ("play_by_play", "game_id", int),
    ("shifts", "game_id", int),
]


# raw data loads into the warehouse (local Docker or CI), never Neon; see ingest/publish.py
WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@localhost:5433/warehouse")


def data_files(folder: Path) -> list[Path]:
    return sorted(p for p in folder.glob("*.json") if not p.name.endswith(".meta.json"))


def read_pair(data_path: Path) -> tuple[dict, dict]:
    meta_path = data_path.with_suffix(".meta.json")
    payload = json.loads(data_path.read_text(encoding="utf-8"))
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    return payload, meta


def existing_keys(conn: psycopg.Connection, table: str, key_column: str) -> set[tuple]:
    query = sql.SQL("select {key}, fetched_at from {table}").format(
        key=sql.Identifier(key_column),
        table=sql.Identifier("raw", table),
    )
    return set(conn.execute(query).fetchall())


def load_dir(
    conn: psycopg.Connection,
    table: str,
    key_column: str,
    parse_key: Callable[[str], date | int],
) -> None:

    query = INSERT.format(
        table=sql.Identifier("raw", table),
        key=sql.Identifier(key_column),
    )
    inserted = skipped = failed = 0
    seen = existing_keys(conn, table, key_column)

    for path in data_files(RAW / table):
        try:
            meta = json.loads(path.with_suffix(".meta.json").read_text(encoding="utf-8"))
            if (
                parse_key(path.stem),
                datetime.fromisoformat(meta["fetched_at"]),
            ) in seen:
                skipped += 1
                continue
            payload, meta = read_pair(path)
            with conn.transaction():
                cur = conn.execute(
                    query,
                    (
                        parse_key(path.stem),
                        Jsonb(payload),
                        meta["url"],
                        meta["status"],
                        meta.get("bytes"),
                        datetime.fromisoformat(meta["fetched_at"]),
                    ),
                )
            if cur.rowcount == 1:
                inserted += 1
            else:
                skipped += 1
        except Exception as e:  # noqa: BLE001 - one bad file must not abort the load; logged and counted
            failed += 1
            print(f"FAIL {path.name}: {type(e).__name__}: {e}")

    print(f"raw.{table}: inserted {inserted}, skipped {skipped}, failed {failed}")


def main() -> None:
    with psycopg.connect(WAREHOUSE_URL, autocommit=True) as conn:
        for table, key_column, parse_key in SOURCES:
            load_dir(conn, table, key_column, parse_key)

        for table, _, _ in SOURCES:
            count = conn.execute(
                sql.SQL("select count(*) from raw.{}").format(sql.Identifier(table))
            ).fetchone()[0]
            print(f"raw.{table}: {count} rows")


if __name__ == "__main__":
    main()
