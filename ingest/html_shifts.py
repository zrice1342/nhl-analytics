"""Shift data from the NHL's HTML time-on-ice reports, for games the shift API leaves empty.

The shift API (api.nhle.com/stats/rest/en/shiftcharts) returns nothing for a good share
of games: 137 of the first 459 in 2026-27, and they never filled in. The NHL still
publishes the same shifts as printable reports, one per team:

    https://www.nhl.com/scores/htmlreports/20262027/TH020163.HTM   home team
    https://www.nhl.com/scores/htmlreports/20262027/TV020163.HTM   visiting team

Each report lists every player ("2 BOUCHARD, EVAN": sweater number, name) and his shifts:
shift number, period, start and end as "elapsed / remaining", and duration. This module
turns the pair into the API's JSON shape ({"data": [...], "total": n}, typeCode 517 rows
with playerId, teamId, period, startTime, endTime, duration), so the loader and
stg_shifts treat it exactly like an API answer. Players are matched by team and sweater
number against the game's play-by-play roster.
"""

import re
from html import unescape

REPORT = "https://www.nhl.com/scores/htmlreports/{season}/{side}{game:06d}.HTM"

PLAYER = re.compile(r'class="playerHeading[^"]*"[^>]*>\s*(\d+)\s+([^<]*)</td>')
ROW = re.compile(
    r"<tr[^>]*>\s*"
    r"<td[^>]*>\s*(\d+)\s*</td>\s*"  # shift number
    r"<td[^>]*>\s*(\d|OT)\s*</td>\s*"  # period
    r"<td[^>]*>\s*(\d+:\d\d)\s*/[^<]*</td>\s*"  # start, elapsed in period
    r"<td[^>]*>\s*(\d+:\d\d)\s*/[^<]*</td>\s*"  # end, elapsed in period
    r"<td[^>]*>\s*(\d+:\d\d)\s*</td>"  # duration
)


def report_urls(game_id: int) -> tuple[str, str]:
    """(home, visitor) report URLs for an NHL game id like 2026020163."""
    start_year = game_id // 1_000_000
    season = f"{start_year}{start_year + 1}"
    game = game_id % 1_000_000
    return (
        REPORT.format(season=season, side="TH", game=game),
        REPORT.format(season=season, side="TV", game=game),
    )


def parse_report(html: str) -> dict[int, list[tuple[int, int, str, str, str]]]:
    """{sweater number: [(shift number, period, start, end, duration), ...]}. Times are
    elapsed in the period, "m:ss" (duration "mm:ss"), as the report prints them."""
    html = unescape(html)
    heads = list(PLAYER.finditer(html))
    out: dict[int, list] = {}
    for i, head in enumerate(heads):
        block = html[head.end() : heads[i + 1].start() if i + 1 < len(heads) else len(html)]
        shifts = out.setdefault(int(head.group(1)), [])
        for n, per, start, end, dur in ROW.findall(block):
            period = 4 if per == "OT" else int(per)
            shifts.append((int(n), period, start, end, dur))
    return out


def _mmss(t: str) -> str:
    m, s = t.split(":")
    return f"{int(m):02d}:{s}"


def to_api_payload(game_id: int, home_html: str, away_html: str, pbp: dict) -> dict:
    """The two reports as a shift-API answer. Players missing from the roster (it
    happens with emergency call-ups) are skipped rather than guessed."""
    roster = {(p["teamId"], p["sweaterNumber"]): p for p in pbp.get("rosterSpots", [])}
    rows = []
    for team, html in ((pbp["homeTeam"], home_html), (pbp["awayTeam"], away_html)):
        for sweater, shifts in sorted(parse_report(html).items()):
            player = roster.get((team["id"], sweater))
            if player is None:
                continue
            for n, period, start, end, dur in shifts:
                rows.append(
                    {
                        # stable ids, well clear of the API's (~17 million)
                        "id": game_id * 10_000 + len(rows),
                        "gameId": game_id,
                        "playerId": player["playerId"],
                        "teamId": team["id"],
                        "teamAbbrev": team.get("abbrev"),
                        "firstName": player["firstName"]["default"],
                        "lastName": player["lastName"]["default"],
                        "period": period,
                        "shiftNumber": n,
                        "startTime": _mmss(start),
                        "endTime": _mmss(end),
                        "duration": dur,
                        "typeCode": 517,
                        "source": "htmlreports",
                    }
                )
    return {"data": rows, "total": len(rows)}
