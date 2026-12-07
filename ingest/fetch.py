import argparse
import json
import time
from datetime import date, timedelta
from pathlib import Path

import httpx

from ingest.html_shifts import report_urls, to_api_payload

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


def shifts_from_reports(game_id: int, pbp: dict) -> bool:
    """Save raw/shifts/{game_id}.json built from the two HTML time-on-ice reports
    (ingest/html_shifts.py). False when a report is missing or has no shifts."""
    pages = []
    for url in report_urls(game_id):
        try:
            resp = httpx.get(url, timeout=30.0, follow_redirects=True)
        except httpx.HTTPError as e:
            print(f"FAIL {type(e).__name__} {url}")
            return False
        if resp.status_code != 200:
            print(f"FAIL {resp.status_code} {url}")
            return False
        pages.append(resp.text)
    payload = to_api_payload(game_id, pages[0], pages[1], pbp)
    if not payload["data"]:
        return False
    out = RAW / "shifts" / f"{game_id}.json"
    body = json.dumps(payload).encode("utf-8")
    out.write_bytes(body)
    meta = {
        "url": report_urls(game_id)[0],
        "status": 200,
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "bytes": len(body),
    }
    out.with_suffix(".meta.json").write_text(json.dumps(meta, indent=2))
    print(f"ok    shifts/{game_id}.json from the HTML reports ({payload['total']} shifts)")
    return True


def nhl_games(payload: dict) -> list[dict]:
    # regular season (2) and playoffs (3) only; skip preseason, All-Star, international
    return [g for g in payload.get("games", []) if g.get("gameType") in (2, 3)]


def is_official(game: dict) -> bool:
    # "OFF" = final and official; "FINAL" can still get stat corrections
    return game.get("gameState") == "OFF"


def is_settled(game: dict) -> bool:
    """Nothing more will happen to this game on this date: official, postponed or cancelled."""
    return is_official(game) or game.get("gameScheduleState") in ("PPD", "CNCL")


def forget(path: Path) -> None:
    path.unlink(missing_ok=True)
    path.with_suffix(".meta.json").unlink(missing_ok=True)


def fetch_day(day: date, pause: float) -> None:
    scores = fetch_scores(day)
    time.sleep(pause)
    if not scores:
        return

    games = nhl_games(scores)
    # Files are never re-downloaded once saved, so a scoreboard saved mid-day would hide
    # that day's games forever. Keep it only once every game is settled; otherwise drop
    # it and the next run tries the day again.
    if not all(is_settled(g) for g in games):
        forget(RAW / "score" / f"{day.isoformat()}.json")
        print(f"not final yet: {day} (will retry next run)")

    for game in games:
        if is_official(game):
            fetch_boxscore(game["id"])
            pbp = fetch_play_by_play(game["id"])
            shifts = fetch_shifts(game["id"])
            # The shift API often has nothing for a game (HTTP 200, empty list). Build the
            # same JSON from the NHL's HTML time-on-ice reports instead; if those aren't up
            # either, keep nothing, so the next run asks again.
            if shifts is not None and not shifts.get("data"):
                forget(RAW / "shifts" / f"{game['id']}.json")
                if not (pbp and shifts_from_reports(game["id"], pbp)):
                    print(f"no shift data yet: {game['id']} (will retry next run)")
            time.sleep(pause)


def season_dates(season: int) -> tuple[date, date] | None:
    """First and last day of a season (e.g. 20252026), playoffs included, from the NHL.
    None if the NHL hasn't published that season yet (e.g. in July)."""
    resp = httpx.get(f"{STATS}/en/season", params={"cayenneExp": f"id={season}"}, timeout=30.0)
    resp.raise_for_status()
    rows = resp.json()["data"]
    if not rows:
        return None
    return (
        date.fromisoformat(rows[0]["startDate"][:10]),
        date.fromisoformat(rows[0]["endDate"][:10]),
    )


def current_season(today: date) -> int:
    """The season a date belongs to, e.g. 2026-12-05 -> 20262027. A season runs from
    October to June, so July starts the next one: summer runs find no games and fetch
    nothing, and the first night in October picks the new season up without a code change."""
    start_year = today.year if today.month >= 7 else today.year - 1
    return start_year * 10000 + start_year + 1


def backfill(season: int, pause: float = 0.4) -> None:
    dates = season_dates(season)
    if dates is None:
        print(f"season {season}: not on the NHL schedule yet, nothing to fetch")
        return
    start, end = dates
    # never today: games still in progress. The nightly run picks yesterday up.
    end = min(end, date.today() - timedelta(days=1))
    print(f"season {season}: {start} to {end}")
    day = start
    while day <= end:
        fetch_day(day, pause)
        day += timedelta(days=1)


if __name__ == "__main__":
    # Already-fetched days and games are skipped from local files, so this is safe to
    # re-run; a nightly run only downloads what's new.
    parser = argparse.ArgumentParser(description="Download a season's raw NHL API data.")
    parser.add_argument(
        "seasons", nargs="*", type=int, help="e.g. 20252026 20262027 (default: the current season)"
    )
    for season in parser.parse_args().seasons or [current_season(date.today())]:
        backfill(season)
