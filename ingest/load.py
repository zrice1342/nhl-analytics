import json
import os
from datetime import date, datetime
from pathlib import Path
import psycopg
from dotenv import load_dotenv
from psycopg.types.json import Jsonb

load_dotenv()

RAW = Path(__file__).resolve().parent.parent / "raw"

INSERT_SCORE = """
    insert into raw.score (score_date, payload, source_url, http_status, response_bytes, fetched_at)
    values (%s, %s, %s, %s, %s, %s)
    on conflict (score_date, fetched_at) do nothing
"""

DATABASE_URL = os.environ["DATABASE_URL"]


def data_files(folder: Path) -> list[Path]:
    return sorted(p for p in folder.glob("*.json") if not p.name.endswith(".meta.json"))


def read_pair(data_path: Path) -> tuple[dict, dict]:
    meta_path = data_path.with_suffix(".meta.json")
    payload = json.loads(data_path.read_text(encoding="utf-8"))
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    return payload, meta


def load_scores(conn: psycopg.Connection) -> None:
    inserted = skipped = failed = 0

    for path in data_files(RAW / "score"):
        try:
            payload, meta = read_pair(path)
            with conn.transaction():
                cur = conn.execute(
                    INSERT_SCORE,
                    (
                        date.fromisoformat(path.stem),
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
        except Exception as e:
            failed += 1
            print(f"FAIL {path.name}: {type(e).__name__}: {e}")

    print(f"raw.score: inserted {inserted}, skipped {skipped}, failed {failed}")


def main() -> None:

    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        load_scores(conn)
        row = conn.execute(
            "select (select count(*) from raw.score), (select count(*) from raw.boxscore)"
        ).fetchone()
        print(f"raw.score rows: {row[0]}, raw.boxscore rows: {row[1]}")


if __name__ == "__main__":
    main()
