import pytest
from fastapi.testclient import TestClient

from api.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_teams_returns_all_32(client):
    r = client.get("/teams")
    assert r.status_code == 200
    assert len(r.json()) == 32


def test_player_found(client):
    r = client.get("/players/8478402")
    assert r.status_code == 200
    assert r.json()["player_name"] == "C. McDavid"


def test_player_not_found_is_404(client):
    assert client.get("/players/1").status_code == 404


def test_player_id_must_be_int(client):
    assert client.get("/players/abc").status_code == 422


def test_leaderboard_respects_limit_and_sort(client):
    r = client.get("/leaderboards/skaters", params={"sort": "goals", "limit": 10})
    assert r.status_code == 200
    goals = [row["goals"] for row in r.json()]
    assert len(goals) == 10
    assert goals == sorted(goals, reverse=True)


def test_leaderboard_rejects_unknown_sort(client):
    r = client.get("/leaderboards/skaters", params={"sort": "drop table"})
    assert r.status_code == 422


def test_leaderboard_limit_is_capped(client):
    r = client.get("/leaderboards/skaters", params={"limit": 10_000})
    assert r.status_code == 422


def test_shots_have_valid_xg(client):
    r = client.get("/games/2024020700/shots")
    assert r.status_code == 200
    shots = r.json()
    assert shots, "expected at least one shot"
    assert all(0 <= s["xg"] <= 1 for s in shots)


def test_unknown_game_is_404(client):
    assert client.get("/games/1/shots").status_code == 404


def test_cors_allows_dev_origin(client):
    r = client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_rejects_other_origins(client):
    r = client.get("/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in r.headers

def test_player_games_are_consistent(client):
    r = client.get("/players/8478402/games")
    assert r.status_code == 200
    games = r.json()
    assert games, "expected at least one game"
    assert all(g["points"] == g["goals"] + g["assists"] for g in games)
    dates = [g["game_date"] for g in games]
    assert dates == sorted(dates)

def test_player_games_unknown_player_is_404(client):
    assert client.get("/players/1/games").status_code == 404
