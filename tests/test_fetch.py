"""Unit tests for ingest/fetch.py: no network, no database. A fake httpx.get stands in for
the NHL API, and raw/ is redirected to a temp folder."""

import json
from datetime import date

import httpx
import pytest

from ingest import fetch


class FakeResponse:
    def __init__(self, status_code: int, body: dict):
        self.status_code = status_code
        self.content = json.dumps(body).encode()

    def json(self) -> dict:
        return json.loads(self.content)

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise httpx.HTTPStatusError(f"{self.status_code}", request=None, response=None)


@pytest.fixture
def api(monkeypatch, tmp_path):
    """Serve canned responses by URL substring; record every URL requested."""
    routes: dict[str, FakeResponse] = {}
    requested: list[str] = []

    def fake_get(url, **kwargs):
        requested.append(url)
        for fragment, response in routes.items():
            if fragment in url:
                return response
        return FakeResponse(404, {})

    monkeypatch.setattr(httpx, "get", fake_get)
    monkeypatch.setattr(fetch, "RAW", tmp_path)
    return routes, requested


@pytest.mark.parametrize(
    ("day", "season"),
    [
        (date(2026, 10, 1), 20262027),
        (date(2026, 12, 31), 20262027),
        (date(2027, 1, 1), 20262027),
        (date(2027, 6, 30), 20262027),  # Stanley Cup Final can run late into June
        (date(2027, 7, 1), 20272028),  # July belongs to the next season
    ],
)
def test_current_season(day, season):
    assert fetch.current_season(day) == season


def test_only_nhl_regular_season_and_playoff_games():
    payload = {
        "games": [
            {"id": 1, "gameType": 1},
            {"id": 2, "gameType": 2},
            {"id": 3, "gameType": 3},
            {"id": 4, "gameType": 4},
        ]
    }
    assert [g["id"] for g in fetch.nhl_games(payload)] == [2, 3]


@pytest.mark.parametrize(
    ("game", "settled"),
    [
        ({"gameState": "OFF"}, True),
        ({"gameState": "FINAL"}, True),  # over; corrections come from re-checks
        ({"gameState": "LIVE"}, False),
        ({"gameState": "FUT", "gameScheduleState": "PPD"}, True),  # postponed: moves to another day
        ({"gameState": "FUT", "gameScheduleState": "CNCL"}, True),
    ],
)
def test_is_settled(game, settled):
    assert fetch.is_settled(game) is settled


def test_land_saves_body_and_meta_then_skips(api, tmp_path):
    routes, requested = api
    routes["/boxscore"] = FakeResponse(200, {"id": 7})
    out = tmp_path / "boxscore" / "7.json"

    assert fetch.land("https://x/v1/gamecenter/7/boxscore", out) == {"id": 7}
    meta = json.loads(out.with_suffix(".meta.json").read_text())
    assert meta["status"] == 200 and meta["bytes"] == len(out.read_bytes())

    # a saved file is never downloaded again
    assert fetch.land("https://x/v1/gamecenter/7/boxscore", out) == {"id": 7}
    assert len(requested) == 1


def test_land_keeps_nothing_on_http_error(api, tmp_path):
    out = tmp_path / "boxscore" / "8.json"
    assert fetch.land("https://x/v1/gamecenter/8/boxscore", out) is None
    assert not out.exists()


def test_fetch_day(api, tmp_path):
    routes, _ = api
    routes["/score/2026-12-05"] = FakeResponse(
        200,
        {
            "games": [
                {"id": 1, "gameType": 2, "gameState": "OFF"},
                {"id": 2, "gameType": 2, "gameState": "LIVE"},
            ]
        },
    )
    routes["/gamecenter/1/boxscore"] = FakeResponse(200, {"id": 1})
    routes["/gamecenter/1/play-by-play"] = FakeResponse(200, {"plays": []})
    routes["gameId=1"] = FakeResponse(200, {"data": []})  # NHL has no shift chart yet

    fetch.fetch_day(date(2026, 12, 5), pause=0)

    # the official game is saved...
    assert (tmp_path / "boxscore" / "1.json").exists()
    assert (tmp_path / "play_by_play" / "1.json").exists()
    # ...but not an empty shift chart, so the next run asks again
    assert not (tmp_path / "shifts" / "1.json").exists()
    # a game still in progress isn't fetched, and the day's scoreboard isn't kept, so the
    # next run comes back for game 2
    assert not (tmp_path / "boxscore" / "2.json").exists()
    assert not (tmp_path / "score" / "2026-12-05.json").exists()
    assert not (tmp_path / "score" / "2026-12-05.meta.json").exists()


def test_fetch_day_keeps_a_settled_scoreboard(api, tmp_path):
    routes, _ = api
    routes["/score/2026-12-06"] = FakeResponse(
        200, {"games": [{"id": 3, "gameType": 2, "gameState": "FUT", "gameScheduleState": "PPD"}]}
    )
    fetch.fetch_day(date(2026, 12, 6), pause=0)
    assert (tmp_path / "score" / "2026-12-06.json").exists()
    # a postponed game has no boxscore to fetch
    assert not (tmp_path / "boxscore").exists()


def test_backfill_skips_a_season_not_yet_scheduled(api, capsys):
    routes, requested = api
    routes["/en/season"] = FakeResponse(200, {"data": []})
    fetch.backfill(20302031, pause=0)
    assert "not on the NHL schedule yet" in capsys.readouterr().out
    assert len(requested) == 1


def test_land_refresh_rewrites_only_changed_content(api, tmp_path):
    routes, requested = api
    out = tmp_path / "boxscore" / "9.json"
    routes["/boxscore"] = FakeResponse(200, {"id": 9, "goals": 3})
    fetch.land("https://x/v1/gamecenter/9/boxscore", out)
    assert (tmp_path / ".fetched").read_text().split() == ["boxscore/9.json"]

    # same bytes again: nothing rewritten, nothing listed for upload
    (tmp_path / ".fetched").unlink()
    fetch.land("https://x/v1/gamecenter/9/boxscore", out, refresh=True)
    assert not (tmp_path / ".fetched").exists()

    # a correction: rewritten and listed
    routes["/boxscore"] = FakeResponse(200, {"id": 9, "goals": 4})
    assert fetch.land("https://x/v1/gamecenter/9/boxscore", out, refresh=True)["goals"] == 4
    assert json.loads(out.read_text())["goals"] == 4
    assert (tmp_path / ".fetched").read_text().split() == ["boxscore/9.json"]
    assert len(requested) == 3


def test_refresh_keeps_a_saved_shift_chart_when_the_api_is_empty(api, tmp_path):
    routes, _ = api
    out = tmp_path / "shifts" / "5.json"
    out.parent.mkdir()
    out.write_text(json.dumps({"data": [{"id": 1}]}))
    routes["gameId=5"] = FakeResponse(200, {"data": []})
    assert fetch.fetch_shifts(5, refresh=True) == {"data": []}
    assert json.loads(out.read_text()) == {"data": [{"id": 1}]}


def test_fetch_day_takes_a_final_game(api, tmp_path):
    routes, _ = api
    routes["/score/2026-12-07"] = FakeResponse(
        200, {"games": [{"id": 4, "gameType": 2, "gameState": "FINAL"}]}
    )
    routes["/gamecenter/4/boxscore"] = FakeResponse(200, {"id": 4})
    routes["/gamecenter/4/play-by-play"] = FakeResponse(200, {"plays": []})
    routes["gameId=4"] = FakeResponse(200, {"data": [{"id": 1}]})
    fetch.fetch_day(date(2026, 12, 7), pause=0)
    assert (tmp_path / "boxscore" / "4.json").exists()
    assert (tmp_path / "shifts" / "4.json").exists()
    # every game is over, so the scoreboard is kept
    assert (tmp_path / "score" / "2026-12-07.json").exists()
