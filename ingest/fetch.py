"""Download the NHL's raw game data into raw/ (one JSON file per API response, plus a
.meta.json saying where and when it came from).

    uv run python -m ingest.fetch            # the current season: anything not yet saved
    uv run python -m ingest.fetch 20252026   # a whole past season
    uv run python -m ingest.fetch --recent   # only the last few days, re-checked (the
                                             # nightly workflow's 10-minute poll)

A game is taken as soon as it is FINAL (about 5 minutes after the horn), not when it
turns OFF (official) a while later. The NHL keeps correcting a game for a day or two, so
the last RECHECK_DAYS days are downloaded again on every run and a file is rewritten
only when its content changed. Every file written is listed in raw/.fetched, which
`ingest.r2 push` reads to know what to upload.
"""

import argparse
import json
import time
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx

from ingest.html_shifts import report_urls, to_api_payload

WEB = "https://api-web.nhle.com"
RAW = Path(__file__).resolve().parent.parent / "raw"
STATS = "https://api.nhle.com/stats/rest"
# days (counting back from today, UTC) whose games are downloaded again on every run, to
# pick up the NHL's corrections; UTC runs ahead of Eastern, so 2 covers last night fully
RECHECK_DAYS = 2


def save(out_path: Path, body: bytes, url: str) -> bool:
    """Write body and its .meta.json unless the file already holds exactly these bytes
    (the NHL API returns identical bytes for unchanged data). True if written."""
    if out_path.exists() and out_path.read_bytes() == body:
        return False
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(body)
    meta = {
        "url": url,
        "status": 200,
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "bytes": len(body),
    }
    out_path.with_suffix(".meta.json").write_text(json.dumps(meta, indent=2))
    # what changed this run, for `ingest.r2 push`
    with (RAW / ".fetched").open("a", encoding="utf-8") as f:
        f.write(out_path.relative_to(RAW).as_posix() + "\n")
    return True


def land(url: str, out_path: Path, refresh: bool = False, keep=None) -> dict | None:
    """The response at url, saved to out_path. A saved file is read back instead of
    downloaded, unless refresh: then it is downloaded again and rewritten if it changed.
    keep(body) False = return the response but don't save it (an empty shift chart).
    On a failed download the saved copy, if any, is returned."""
    if out_path.exists() and not refresh:
        print(f"skip  {out_path.parent.name}/{out_path.name}")
        return json.loads(out_path.read_text(encoding="utf-8"))

    def saved() -> dict | None:
        return json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else None

    try:
        resp = httpx.get(url, timeout=30.0)
    except httpx.HTTPError as e:
        print(f"FAIL {type(e).__name__} {url}")
        return saved()

    if resp.status_code != 200:
        print(f"FAIL {resp.status_code} {url}")
        return saved()

    body = resp.json()
    if keep is not None and not keep(body):
        return body
    if save(out_path, resp.content, url):
        print(f"ok    {out_path.parent.name}/{out_path.name} ({len(resp.content):,} bytes)")
    else:
        print(f"same  {out_path.parent.name}/{out_path.name}")
    return body


def fetch_scores(day: date, refresh: bool = False) -> dict | None:
    d = day.isoformat()
    return land(f"{WEB}/v1/score/{d}", RAW / "score" / f"{d}.json", refresh)


def fetch_boxscore(game_id: int, refresh: bool = False) -> dict | None:
    """Detailed stats for one game: team totals plus player-level numbers."""
    return land(
        f"{WEB}/v1/gamecenter/{game_id}/boxscore",
        RAW / "boxscore" / f"{game_id}.json",
        refresh,
    )


def fetch_play_by_play(game_id: int, refresh: bool = False) -> dict | None:
    """Every event in one game: shots with x/y coords, hits, faceoffs, penalties, goals."""
    return land(
        f"{WEB}/v1/gamecenter/{game_id}/play-by-play",
        RAW / "play_by_play" / f"{game_id}.json",
        refresh,
    )


def fetch_shifts(game_id: int, refresh: bool = False) -> dict | None:
    """Every player shift in one game: start/end times, used for line combinations.
    An empty chart (the NHL often has none yet) is never saved, so it can't replace a
    good copy and the next run asks again."""
    return land(
        f"{STATS}/en/shiftcharts?cayenneExp=gameId={game_id}",
        RAW / "shifts" / f"{game_id}.json",
        refresh,
        keep=lambda body: bool(body.get("data")),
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
    body = json.dumps(payload).encode("utf-8")
    if save(RAW / "shifts" / f"{game_id}.json", body, report_urls(game_id)[0]):
        print(f"ok    shifts/{game_id}.json from the HTML reports ({payload['total']} shifts)")
    else:
        print(f"same  shifts/{game_id}.json (HTML reports)")
    return True


def nhl_games(payload: dict) -> list[dict]:
    # regular season (2) and playoffs (3) only; skip preseason, All-Star, international
    return [g for g in payload.get("games", []) if g.get("gameType") in (2, 3)]


def is_final(game: dict) -> bool:
    # "FINAL" = over, data up ~5 minutes after the horn; "OFF" = official, a while later.
    # Corrections to either are picked up by re-checking the last RECHECK_DAYS days.
    return game.get("gameState") in ("FINAL", "OFF")


def is_settled(game: dict) -> bool:
    """Nothing more will be played on this date: over, postponed or cancelled."""
    return is_final(game) or game.get("gameScheduleState") in ("PPD", "CNCL")


def forget(path: Path) -> None:
    path.unlink(missing_ok=True)
    path.with_suffix(".meta.json").unlink(missing_ok=True)


def fetch_day(day: date, pause: float, refresh: bool = False) -> None:
    """One day's scoreboard and its finished games. refresh: download everything again
    (the recent days, which the NHL may still correct)."""
    scores = fetch_scores(day, refresh)
    time.sleep(pause)
    if not scores:
        return

    games = nhl_games(scores)
    # Days older than RECHECK_DAYS are never downloaded again, so a scoreboard saved
    # mid-day would hide that day's late games. Keep it only once every game is over;
    # otherwise drop it and the next run tries the day again.
    if not all(is_settled(g) for g in games):
        forget(RAW / "score" / f"{day.isoformat()}.json")
        print(f"not final yet: {day} (will retry next run)")

    for game in games:
        if is_final(game):
            fetch_boxscore(game["id"], refresh)
            pbp = fetch_play_by_play(game["id"], refresh)
            shifts = fetch_shifts(game["id"], refresh)
            # The shift API often has nothing for a game (HTTP 200, empty list). Build the
            # same JSON from the NHL's HTML time-on-ice reports instead; if those aren't up
            # either, nothing is saved, so the next run asks again.
            no_chart = shifts is not None and not shifts.get("data")
            if no_chart and not (pbp and shifts_from_reports(game["id"], pbp)):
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


def utc_today() -> date:
    return datetime.now(UTC).date()


def backfill(season: int, pause: float = 0.4) -> None:
    dates = season_dates(season)
    if dates is None:
        print(f"season {season}: not on the NHL schedule yet, nothing to fetch")
        return
    start, end = dates
    # up to today: games already over are taken, the rest wait for the next run
    today = utc_today()
    end = min(end, today)
    print(f"season {season}: {start} to {end}")
    day = start
    while day <= end:
        fetch_day(day, pause, refresh=day >= today - timedelta(days=RECHECK_DAYS))
        day += timedelta(days=1)


def recent(pause: float = 0.4) -> None:
    """Only the last RECHECK_DAYS days and today, everything downloaded again. Cheap
    enough to run every few minutes; raw/.fetched then lists what is new or corrected."""
    today = utc_today()
    for back in range(RECHECK_DAYS, -1, -1):
        fetch_day(today - timedelta(days=back), pause, refresh=True)


if __name__ == "__main__":
    # Already-fetched days and games are skipped from local files, so this is safe to
    # re-run; a nightly run only downloads what's new.
    parser = argparse.ArgumentParser(description="Download a season's raw NHL API data.")
    parser.add_argument(
        "seasons", nargs="*", type=int, help="e.g. 20252026 20262027 (default: the current season)"
    )
    parser.add_argument(
        "--recent", action="store_true", help=f"only the last {RECHECK_DAYS} days, re-checked"
    )
    args = parser.parse_args()
    if args.recent:
        recent()
    else:
        for season in args.seasons or [current_season(utc_today())]:
            backfill(season)
