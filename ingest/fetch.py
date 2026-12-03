import json
import time
from datetime import date, timedelta
from pathlib import Path

import httpx

WEB = "https://api-web.nhle.com"
RAW = Path(__file__).resolve().parent.parent / "raw"
STATS = "https://api.nhle.com/stats/rest"


def land(url: str, out_path: Path) -> dict | None:

    out_path.parent.mkdir(parents=True, exist_ok=True)

    if out_path.exists():
        print(f"skip  {out_path.parent.name}/{out_path.name}")
        return json.loads(out_path.read_text(encoding="utf-8"))

    try:
        resp = httpx.get(url, timeout=30.0)
    except httpx.HTTPError as e:
        print(f"FAIL {type(e).__name__} {url}")
        return None

    if resp.status_code != 200:
        print(f"FAIL {resp.status_code} {url}")
        return None

    out_path.write_bytes(resp.content)

    meta = {
        "url": url,
        "status": resp.status_code,
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "bytes": len(resp.content),
    }

    out_path.with_suffix(".meta.json").write_text(json.dumps(meta, indent=2))

    print(f"ok {out_path.parent.name}/{out_path.name} ({len(resp.content):,} bytes)")

    return resp.json()


def fetch_scores(day: date) -> dict | None:
    d = day.isoformat()
    return land(f"{WEB}/v1/score/{d}", RAW / "score" / f"{d}.json")


def fetch_boxscore(game_id: int) -> dict | None:
    """Detailed stats for one game: team totals plus player-level numbers."""
    return land(
        f"{WEB}/v1/gamecenter/{game_id}/boxscore",
        RAW / "boxscore" / f"{game_id}.json",
    )


def fetch_play_by_play(game_id: int) -> dict | None:
    """Every event in one game: shots with x/y coords, hits, faceoffs, penalties, goals."""
    return land(
        f"{WEB}/v1/gamecenter/{game_id}/play-by-play",
        RAW / "play_by_play" / f"{game_id}.json",
    )


def fetch_shifts(game_id: int) -> dict | None:
    """Every player shift in one game: start/end times, used for line combinations."""
    return land(
        f"{STATS}/en/shiftcharts?cayenneExp=gameId={game_id}",
        RAW / "shifts" / f"{game_id}.json",
    )


def game_ids_from_scores(payload: dict) -> list[int]:
    # regular season (2) and playoffs (3) only; skip preseason, All-Star, international
    return [g["id"] for g in payload.get("games", []) if g.get("gameType") in (2, 3)]


def backfill(start: date, days: int, pause: float = 0.4) -> None:
    for i in range(days):
        day = start + timedelta(days=i)
        scores = fetch_scores(day)
        time.sleep(pause)

        if not scores:
            continue

        for game_id in game_ids_from_scores(scores):
            fetch_boxscore(game_id)
            fetch_play_by_play(game_id)
            fetch_shifts(game_id)
            time.sleep(pause)


if __name__ == "__main__":
    # 2024-25: opening night (Prague) through the Stanley Cup Final.
    # Already-fetched days are skipped from local files, so this is safe to re-run.
    start, end = date(2024, 10, 4), date(2025, 6, 17)
    backfill(start, days=(end - start).days + 1)
