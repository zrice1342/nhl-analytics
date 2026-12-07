"""ingest/html_shifts.py: the NHL's HTML time-on-ice reports as shift-API JSON. Offline:
a trimmed copy of the report's markup (two players, the second with an OT shift)."""

from ingest.html_shifts import parse_report, report_urls, to_api_payload


def player_block(sweater: int, name: str, rows: list[tuple]) -> str:
    out = [
        (
            '<td align="center" valign="top" class="playerHeading + border" colspan="8">'
            f"{sweater} {name}</td>"
        ),
        "<tr><td>Shift #</td><td>Per</td><td>Start</td><td>End</td><td>Duration</td></tr>",
    ]
    for n, per, start, end, dur in rows:
        out.append(
            '<tr class="oddColor">'
            f'<td align="center" class="lborder + bborder">{n}</td>'
            f'<td align="center" class="lborder + bborder">{per}</td>'
            f'<td align="center" class="lborder + bborder">{start} / 19:25</td>'
            f'<td align="center" class="lborder + bborder">{end} / 18:50</td>'
            f'<td align="center" class="lborder + bborder">{dur}</td>'
            '<td align="center" class="lborder + bborder + rborder">&nbsp;</td></tr>'
        )
    return "\n".join(out)


HOME = "<html>" + player_block(2, "BOUCHARD, EVAN", [(1, 1, "0:00", "0:35", "00:35"), (2, 1, "2:20", "3:02", "00:42")]) + player_block(97, "MCDAVID, CONNOR", [(1, "OT", "0:00", "1:05", "01:05")]) + "</html>"  # fmt: skip
AWAY = "<html>" + player_block(20, "AHO, SEBASTIAN", [(1, 2, "10:01", "10:48", "00:47")]) + player_block(99, "CALLUP, EMERGENCY", [(1, 1, "5:00", "5:30", "00:30")]) + "</html>"  # fmt: skip

PBP = {
    "homeTeam": {"id": 22, "abbrev": "EDM"},
    "awayTeam": {"id": 12, "abbrev": "CAR"},
    "rosterSpots": [
        {"teamId": 22, "playerId": 8480803, "sweaterNumber": 2,
         "firstName": {"default": "Evan"}, "lastName": {"default": "Bouchard"}},
        {"teamId": 22, "playerId": 8478402, "sweaterNumber": 97,
         "firstName": {"default": "Connor"}, "lastName": {"default": "McDavid"}},
        {"teamId": 12, "playerId": 8478427, "sweaterNumber": 20,
         "firstName": {"default": "Sebastian"}, "lastName": {"default": "Aho"}},
    ],
}  # fmt: skip


def test_report_urls():
    assert report_urls(2026020163) == (
        "https://www.nhl.com/scores/htmlreports/20262027/TH020163.HTM",
        "https://www.nhl.com/scores/htmlreports/20262027/TV020163.HTM",
    )


def test_parse_report_reads_every_shift_and_overtime():
    shifts = parse_report(HOME)
    assert shifts[2] == [(1, 1, "0:00", "0:35", "00:35"), (2, 1, "2:20", "3:02", "00:42")]
    assert shifts[97] == [(1, 4, "0:00", "1:05", "01:05")]


def test_payload_matches_the_shift_api_shape():
    payload = to_api_payload(2026020163, HOME, AWAY, PBP)
    rows = payload["data"]
    # the emergency call-up isn't on the roster: skipped, not guessed
    assert payload["total"] == len(rows) == 4
    first = rows[0]
    assert first["playerId"] == 8480803 and first["teamId"] == 22
    assert (first["period"], first["startTime"], first["endTime"], first["duration"]) == (
        1,
        "00:00",
        "00:35",
        "00:35",
    )
    assert first["typeCode"] == 517
    aho = next(r for r in rows if r["playerId"] == 8478427)
    assert (aho["teamId"], aho["startTime"], aho["endTime"]) == (12, "10:01", "10:48")
    # ids are unique and stable
    assert len({r["id"] for r in rows}) == 4
    assert to_api_payload(2026020163, HOME, AWAY, PBP) == payload
