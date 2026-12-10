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


def test_ping_skips_the_database(client, monkeypatch):
    from api import main

    def no_db():
        raise AssertionError("/ping must not open a database connection")

    monkeypatch.setattr(main.pool, "connection", no_db)
    r = client.get("/ping")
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
    goals = [row["goals"] for row in r.json()["rows"]]
    assert len(goals) == 10
    assert goals == sorted(goals, reverse=True)


def test_leaderboard_sorts_ascending(client):
    params = {"sort": "goals", "order": "asc", "limit": 20}
    r = client.get("/leaderboards/skaters", params=params)
    assert r.status_code == 200
    goals = [row["goals"] for row in r.json()["rows"]]
    assert goals == sorted(goals)


def test_leaderboard_rejects_unknown_order(client):
    r = client.get("/leaderboards/skaters", params={"order": "sideways"})
    assert r.status_code == 422


def test_leaderboard_pages_do_not_overlap(client):
    # offset pagination needs a deterministic order (player_id tie-breaker);
    # without it, tied players can repeat or vanish between pages
    params = {"sort": "points", "limit": 50}
    page1 = client.get("/leaderboards/skaters", params={**params, "offset": 0}).json()
    page2 = client.get("/leaderboards/skaters", params={**params, "offset": 50}).json()
    assert page1["total"] == page2["total"] > 100
    ids1 = {row["player_id"] for row in page1["rows"]}
    ids2 = {row["player_id"] for row in page2["rows"]}
    assert len(ids1) == len(ids2) == 50
    assert not ids1 & ids2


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


ZONES = {
    "low_slot",
    "high_slot",
    "left_circle",
    "right_circle",
    "left_point",
    "center_point",
    "right_point",
    "behind_net",
    "outside_oz",
}


def test_player_shots_are_consistent(client):
    params = {"season": 20242025, "game_type": 2}
    r = client.get("/players/8478402/shots", params=params)
    assert r.status_code == 200
    shots = r.json()
    assert shots, "expected at least one shot"
    assert all(s["shot_zone"] in ZONES for s in shots)
    assert all(0 <= s["xg"] <= 1 for s in shots)
    # play-by-play goals must match boxscore goals for the same season and game type
    games = client.get("/players/8478402/games", params=params).json()
    assert sum(s["is_goal"] for s in shots) == sum(g["goals"] for g in games)


def test_player_shots_unknown_player_is_404(client):
    assert client.get("/players/1/shots").status_code == 404


def test_player_games_split_by_game_type(client):
    params = {"season": 20242025}
    regular = client.get("/players/8478402/games", params={**params, "game_type": 2}).json()
    playoffs = client.get("/players/8478402/games", params={**params, "game_type": 3}).json()
    assert regular and playoffs, "expected games in both"
    # season-independent: every playoff game comes after every regular-season game
    assert max(g["game_date"] for g in regular) < min(g["game_date"] for g in playoffs)
    # the split is a partition: no game appears in both
    assert not {g["game_id"] for g in regular} & {g["game_id"] for g in playoffs}


def test_game_split_games_type(client):
    assert client.get("/players/8478402/games?game_type=1").status_code == 422


def test_player_seasons_match_game_log(client):
    r = client.get("/players/8478402/seasons")
    assert r.status_code == 200
    seasons = {(s["season"], s["game_type"]): s for s in r.json()}
    assert {(20242025, 2), (20242025, 3)} <= seasons.keys()
    # season totals must equal the sum of the game log they aggregate
    for game_type in (2, 3):
        params = {"season": 20242025, "game_type": game_type}
        games = client.get("/players/8478402/games", params=params).json()
        totals = seasons[(20242025, game_type)]
        assert totals["gp"] == len(games)
        assert totals["points"] == sum(g["points"] for g in games)


def test_streaks_match_game_log(client):
    """Streak lengths recomputed from the game log; the game-log ixG adds up to the season's."""
    params = {"season": 20242025, "game_type": 2}
    games = client.get("/players/8478402/games", params=params).json()
    season = next(
        s
        for s in client.get("/players/8478402/seasons").json()
        if (s["season"], s["game_type"]) == (20242025, 2)
    )

    # split the season into runs of point / no-point games
    runs: list[tuple[bool, int]] = []
    for g in games:
        hit = g["points"] > 0
        if runs and runs[-1][0] == hit:
            runs[-1] = (hit, runs[-1][1] + 1)
        else:
            runs.append((hit, 1))

    assert season["longest_point_streak"] == max(n for hit, n in runs if hit)
    assert season["longest_point_drought"] == max((n for hit, n in runs if not hit), default=0)
    last_hit, last_len = runs[-1]
    assert season["current_point_run"] == (last_len if last_hit else -last_len)
    assert season["multi_point_games"] == sum(g["points"] >= 2 for g in games)
    assert season["point_game_pct"] == pytest.approx(
        sum(g["points"] > 0 for g in games) / len(games)
    )
    assert sum(g["ixg"] for g in games) == pytest.approx(season["ixg"])
    # 82 games, plenty of each result: the runs test has a value
    assert season["point_streakiness"] is not None


def test_leaderboard_sorts_by_streakiness(client):
    r = client.get(
        "/leaderboards/skaters",
        params={"season": 20242025, "sort": "point_streakiness", "limit": 5},
    )
    assert r.status_code == 200
    values = [row["point_streakiness"] for row in r.json()["rows"]]
    assert values == sorted(values, reverse=True)


def test_goalie_consistency(client):
    goalies = client.get("/leaderboards/goalies", params={"season": 20242025}).json()
    workhorses = [g for g in goalies if g["starts"] >= 40]
    assert workhorses
    for g in workhorses:
        # a dispersion ratio: chance alone gives ~0.65-1.4 over a season of starts
        assert 0.3 < g["volatility"] < 3
        assert g["gsax_streakiness"] is not None
        assert g["gsax_per_start_sd"] > 0
    # the league as a whole swings about as much as chance predicts
    mean = sum(g["volatility"] for g in workhorses) / len(workhorses)
    assert 0.8 < mean < 1.25
    # too few starts to judge: left blank
    assert all(g["volatility"] is None for g in goalies if g["starts"] < 10)


def test_player_seasons_unknown_player_is_404(client):
    assert client.get("/players/1/seasons").status_code == 404


def test_team_leaderboard_is_consistent(client):
    r = client.get("/leaderboards/teams", params={"season": 20242025, "game_type": 2})
    assert r.status_code == 200
    teams = r.json()
    assert len(teams) == 32
    assert all(t["wins"] + t["losses"] + t["ot_losses"] == t["gp"] for t in teams)
    assert all(t["points"] == 2 * t["wins"] + t["ot_losses"] for t in teams)
    # every power play is someone else's penalty kill: league totals must balance
    assert sum(t["pp_opportunities"] for t in teams) == sum(t["times_shorthanded"] for t in teams)
    assert sum(t["pp_goals"] for t in teams) == sum(t["pp_goals_against"] for t in teams)
    assert sum(t["goals_for"] for t in teams) == sum(t["goals_against"] for t in teams)
    # every power-play minute and chance is another team's penalty kill
    assert sum(t["pp_toi_seconds"] for t in teams) == sum(t["pk_toi_seconds"] for t in teams)
    assert abs(sum(t["pp_xgf"] for t in teams) - sum(t["pk_xga"] for t in teams)) < 1e-6


def test_team_seasons_and_404(client):
    r = client.get("/teams/22/seasons")  # EDM
    assert r.status_code == 200
    assert {(s["season"], s["game_type"]) for s in r.json()} >= {(20242025, 2), (20242025, 3)}
    assert client.get("/teams/1234/seasons").status_code == 404
    assert client.get("/teams/1234").status_code == 404


def test_team_lines_shape_and_filter(client):
    params = {"season": 20242025, "game_type": 2, "min_toi_minutes": 50}
    units = client.get("/teams/22/lines", params=params).json()
    # PK units fragment far more than lines (Edmonton's top PK unit: ~44 min), so check
    # that every unit type exists at a lower threshold
    low = client.get("/teams/22/lines", params={**params, "min_toi_minutes": 10}).json()
    assert {u["unit_type"] for u in low} == {"F", "D", "PP", "PK"}
    sizes = {"F": {3}, "D": {2}, "PP": {3, 4, 5}, "PK": {3, 4, 5}}
    assert all(len(u["players"]) in sizes[u["unit_type"]] for u in units)
    assert all(u["toi_seconds"] >= 50 * 60 for u in units)
    tois = [u["toi_seconds"] for u in units]
    assert tois == sorted(tois, reverse=True)
    pp = client.get("/teams/22/lines", params={**params, "unit_type": "PP"}).json()
    assert pp and all(u["unit_type"] == "PP" and u["situation"] == "pp" for u in pp)


def test_player_linemates_include_player(client):
    r = client.get("/players/8478402/linemates", params={"season": 20242025, "game_type": 2})
    assert r.status_code == 200
    units = r.json()
    assert units and all(8478402 in [p["player_id"] for p in u["players"]] for u in units)
    assert client.get("/players/1/linemates").status_code == 404


def test_team_shot_map_reconciles(client):
    params = {"season": 20242025, "game_type": 2}
    m = client.get("/teams/22/shot-map", params=params).json()
    assert m["team_toi_5v5_seconds"] > 0
    assert m["league_toi_5v5_seconds"] > m["team_toi_5v5_seconds"]
    league_for = sum(b["league_shots"] for b in m["bins"])
    assert all(b["shots_for"] <= b["league_shots"] for b in m["bins"])
    # every shot for one team is a shot against another: summed over all 32 teams,
    # shots against must equal the league total exactly
    teams = client.get("/leaderboards/teams", params=params).json()
    total_against = sum(
        b["shots_against"]
        for t in teams
        for b in client.get(f"/teams/{t['team_id']}/shot-map", params=params).json()["bins"]
    )
    assert total_against == league_for
    assert client.get("/teams/1234/shot-map").status_code == 404


def test_team_games_match_season_totals(client):
    params = {"season": 20242025, "game_type": 2}
    games = client.get("/teams/22/games", params=params).json()
    season = next(s for s in client.get("/teams/22/seasons").json() if s["game_type"] == 2)
    assert len(games) == season["gp"]
    assert sum(g["result"] == "W" for g in games) == season["wins"]
    assert sum(g["pp_goals"] for g in games) == season["pp_goals"]
    assert sum(g["pp_opportunities"] for g in games) == season["pp_opportunities"]
    dates = [g["game_date"] for g in games]
    assert dates == sorted(dates)
    assert client.get("/teams/1234/games").status_code == 404


def test_team_roster_reconciles_with_team_totals(client):
    params = {"season": 20242025, "game_type": 2}
    roster = client.get("/teams/22/players", params=params).json()
    season = next(s for s in client.get("/teams/22/seasons").json() if s["game_type"] == 2)
    skaters = roster["forwards"] + roster["defence"]
    assert all(s["position"] != "D" for s in roster["forwards"])
    assert all(s["position"] == "D" for s in roster["defence"])
    # exact for EDM; 3 teams in 2024-25 also had a goal scored by their goalie
    assert sum(s["goals"] for s in skaters) == season["goals_for"]
    assert all(0 < s["gp"] <= season["gp"] for s in skaters)
    goalies = roster["goalies"]
    assert sum(g["wins"] for g in goalies) == season["wins"]
    assert (
        sum(g["losses"] + g["ot_losses"] for g in goalies) == season["losses"] + season["ot_losses"]
    )
    assert abs(sum(g["gsax"] for g in goalies) - season["gsax"]) < 1e-6
    assert client.get("/teams/1234/players").status_code == 404


def test_traded_player_is_split_between_his_teams(client):
    coyle = 8475745  # Boston, then Colorado at the 2025 deadline
    params = {"season": 20242025, "game_type": 2}
    season = next(
        s
        for s in client.get(f"/players/{coyle}/seasons").json()
        if (s["season"], s["game_type"]) == (20242025, 2)
    )
    parts = []
    for team_id in (6, 21):  # BOS, COL
        roster = client.get(f"/teams/{team_id}/players", params=params).json()
        parts.append(next(s for s in roster["forwards"] if s["player_id"] == coyle))
    assert all(p["gp"] < season["gp"] for p in parts)
    for stat in ("gp", "goals", "points", "toi_seconds"):
        assert sum(p[stat] for p in parts) == season[stat], stat


def test_player_situations_add_up(client):
    params = {"season": 20242025, "game_type": 2}
    r = client.get("/players/8478402/situations", params=params)
    assert r.status_code == 200
    rows = {row["situation"]: row for row in r.json()}
    assert list(rows) == ["all", "5v5", "pp", "pk", "other"]
    parts = [rows[s] for s in ("5v5", "pp", "pk", "other")]
    for stat in ("goals", "primary_assists", "points", "toi_seconds"):
        assert rows["all"][stat] == sum(p[stat] for p in parts), stat
    season = next(s for s in client.get("/players/8478402/seasons").json() if s["game_type"] == 2)
    assert rows["all"]["points"] == season["points"]
    assert client.get("/players/1/situations").status_code == 404


HELLEBUYCK = 8476945


def test_goalie_leaderboard_is_consistent(client):
    goalies = client.get(
        "/leaderboards/goalies", params={"season": 20242025, "game_type": 2}
    ).json()
    assert len(goalies) > 60
    # a goal the NHL doesn't count as a shot (e.g. an own goal) makes saves + GA exceed shots
    assert all(0 <= g["saves"] + g["goals_against"] - g["shots_against"] <= 2 for g in goalies)
    assert all(abs(g["gsax"] - (g["xga"] - g["goals_against"])) < 1e-6 for g in goalies)
    # xG is calibrated, so the league's goalies as a whole are close to zero GSAx
    assert abs(sum(g["gsax"] for g in goalies)) < 0.01 * sum(g["goals_against"] for g in goalies)


def test_goalie_games_match_season(client):
    params = {"season": 20242025, "game_type": 2}
    season = next(
        s for s in client.get(f"/players/{HELLEBUYCK}/goalie-seasons").json() if s["game_type"] == 2
    )
    games = client.get(f"/players/{HELLEBUYCK}/goalie-games", params=params).json()
    assert len(games) == season["gp"]
    assert sum(g["goals_against"] for g in games) == season["goals_against"]
    assert abs(sum(g["gsax"] for g in games) - season["gsax"]) < 1e-6
    assert client.get("/players/1/goalie-games").status_code == 404


def test_team_gsax_is_sum_of_its_goalies(client):
    params = {"season": 20242025, "game_type": 2}
    team = next(
        t for t in client.get("/leaderboards/teams", params=params).json() if t["abbrev"] == "WPG"
    )
    goalies = client.get("/leaderboards/goalies", params=params).json()
    wpg = sum(g["gsax"] for g in goalies if g["teams"] == "WPG")
    assert abs(team["gsax"] - wpg) < 1e-6


def test_skater_playmaking_and_defence(client):
    params = {"season": 20242025, "game_type": 2}
    page = client.get(
        "/leaderboards/skaters", params={**params, "sort": "penalty_diff", "limit": 200}
    ).json()["rows"]
    assert all(r["penalty_diff"] == r["penalties_drawn"] - r["penalties_taken"] for r in page)
    diffs = [r["penalty_diff"] for r in page]
    assert diffs == sorted(diffs, reverse=True)
    assert all(r["primary_points_pct"] is None or 0 <= r["primary_points_pct"] <= 1 for r in page)

    # lower-is-better stats sort ascending with nulls last
    rel = client.get(
        "/leaderboards/skaters",
        params={**params, "sort": "xga_per60_rel_5v5", "order": "asc", "min_toi_5v5_minutes": 500},
    ).json()["rows"]
    values = [r["xga_per60_rel_5v5"] for r in rel]
    assert None not in values and values == sorted(values)

    # season columns agree with the situation splits they come from
    sits = {
        r["situation"]: r for r in client.get("/players/8478402/situations", params=params).json()
    }
    season = next(s for s in client.get("/players/8478402/seasons").json() if s["game_type"] == 2)
    assert season["pp_points_per60"] == sits["pp"]["points_per60"]
    assert season["pk_toi_seconds"] == sits["pk"]["toi_seconds"]
    assert season["primary_assists_per60_5v5"] == sits["5v5"]["primary_assists_per60"]


def test_percentiles(client):
    params = {"season": 20242025, "game_type": 2}
    r = client.get("/players/8478402/percentiles", params=params)
    assert r.status_code == 200
    body = r.json()
    assert body["group"].startswith("forwards")
    stats = {s["stat"]: s for s in body["stats"]}
    assert all(s["percentile"] is None or 0 <= s["percentile"] <= 1 for s in stats.values())
    # McDavid is near the top of the league in 5v5 scoring
    assert stats["points_per60_5v5"]["percentile"] > 0.9

    goalie = client.get(f"/players/{HELLEBUYCK}/percentiles", params=params).json()
    assert goalie["group"].startswith("goalies")
    g = {s["stat"]: s for s in goalie["stats"]}
    assert g["gsax"]["percentile"] == 1.0  # league leader
    # gaa is lower-is-better, so the ranking is flipped: a low GAA is a high percentile
    assert g["gaa"]["percentile"] > 0.9

    assert client.get("/players/1/percentiles").status_code == 404


def test_team_goal_breakdown_adds_up(client):
    teams = client.get("/leaderboards/teams", params={"season": 20242025, "game_type": 2}).json()
    parts = (
        "gd_xg_5v5",
        "gd_xg_special",
        "gd_xg_other",
        "gd_finishing",
        "gd_goaltending",
        "gd_empty_net",
        "gd_unexplained",
    )
    for t in teams:
        assert abs(sum(t[p] for p in parts) - t["goal_diff"]) < 1e-6
        assert abs(t["gd_unexplained"]) <= 3
        assert abs(t["gd_goaltending"] - t["gsax"]) < 1e-3
    # score adjustment reweights shots but the league's xG for and against still balance
    adj = [t["sva_xgf_pct_5v5"] for t in teams]
    assert 0.49 < sum(adj) / len(adj) < 0.51


def test_skater_impact_parts_add_up(client):
    rows = client.get(
        "/leaderboards/skaters",
        params={"season": 20242025, "game_type": 2, "sort": "impact_total", "limit": 100},
    ).json()["rows"]
    parts = (
        "impact_ev_offence",
        "impact_ev_defence",
        "impact_pp",
        "impact_pk",
        "impact_finishing",
        "impact_penalties",
    )
    for r in rows:
        assert abs(sum(r[p] for p in parts) - r["impact_total"]) < 1e-6
    assert all(0 <= r["oz_faceoff_pct"] <= 1 for r in rows if r["oz_faceoff_pct"] is not None)


def test_wowy(client):
    params = {"season": 20242025, "game_type": 2}
    rows = client.get("/players/8478402/wowy", params=params).json()
    assert len(rows) >= 5
    together = [r["toi_together_seconds"] for r in rows]
    assert together == sorted(together, reverse=True)
    assert all(r["player_apart_seconds"] >= 0 and r["teammate_apart_seconds"] >= 0 for r in rows)
    assert any(r["teammate_name"] == "L. Draisaitl" for r in rows)


def test_player_search(client):
    rows = client.get("/players/search", params={"q": "mcdav"}).json()
    assert any(r["player_id"] == 8478402 for r in rows)
    # full names work, and goalies are included
    rows = client.get("/players/search", params={"q": "connor hell"}).json()
    assert [r["full_name"] for r in rows] == ["Connor Hellebuyck"]
    assert rows[0]["is_goalie"]
    # names that start with the query rank above names that only contain it
    rows = client.get("/players/search", params={"q": "connor"}).json()
    assert all(r["full_name"].lower().startswith("connor") for r in rows[:3])
    # wildcards are literal, not "match everything"
    assert client.get("/players/search", params={"q": "%%"}).json() == []
    assert client.get("/players/search", params={"q": "a"}).status_code == 422


def test_teams_have_full_names(client):
    teams = {t["abbrev"]: t for t in client.get("/teams").json()}
    assert len(teams) == 32
    assert teams["TOR"]["full_name"] == "Toronto Maple Leafs"
    # one row per franchise under its latest name (the 2024-25 Utah Hockey Club is folded in)
    assert teams["UTA"]["full_name"] == "Utah Mammoth"


def test_seasons_and_default_season(client):
    seasons = client.get("/seasons").json()
    assert seasons, "no seasons"
    assert [s["season"] for s in seasons] == sorted((s["season"] for s in seasons), reverse=True)
    by_season = {s["season"]: s for s in seasons}
    full = by_season[20242025]
    assert full["has_playoffs"] and full["regular_games"] == 82
    assert 16 <= full["playoff_games"] <= 28  # the two finalists played 4 rounds
    # no season = the latest one
    latest = seasons[0]["season"]
    default = client.get("/leaderboards/teams").json()
    explicit = client.get("/leaderboards/teams", params={"season": latest}).json()
    assert default == explicit
    # a season with no data is empty, not an error
    assert client.get("/leaderboards/teams", params={"season": 19001901}).json() == []


def test_scoring_breakdown_adds_up(client):
    rows = client.get("/players/8478402/breakdown", params={"season": 20252026}).json()
    assert {r["baseline_type"] for r in rows} == {"normal", "position"}
    for r in rows:
        bars = r["contrib_toi"] + r["contrib_chances"] + r["contrib_finishing"] + r["contrib_ipp"]
        assert r["baseline_points"] + bars == pytest.approx(r["actual_points"], abs=0.01)
        if r["finish_split"]:
            assert r["contrib_finish_own"] + r["contrib_finish_tm"] == pytest.approx(
                r["contrib_finishing"], abs=0.01
            )
        else:
            assert r["contrib_finish_own"] is None and r["contrib_finish_tm"] is None
        # empty-net points sit outside the identity; with them it's his official total
        # (2025-26 has shift data for every game)
        assert r["gp"] == r["gp_all"]
        assert r["actual_points"] + r["en_points"] == r["points_all"]
        # minutes per game for the labels; against the position average the baseline
        # plays his minutes, so there is no ice-time bar
        assert 10 < r["toi_per_gp_now"] < 30 and 0 < r["toi_pp_per_gp_now"] < r["toi_per_gp_now"]
        if r["baseline_type"] == "position":
            assert r["contrib_toi"] == 0
            assert r["toi_per_gp_base"] == pytest.approx(r["toi_per_gp_now"])


def test_scoring_breakdown_unknown_player_is_404(client):
    assert client.get("/players/1/breakdown", params={"season": 20252026}).status_code == 404


def test_leaderboard_sorts_by_points_vs_sustainable(client):
    rows = client.get(
        "/leaderboards/skaters",
        params={"season": 20252026, "sort": "points_vs_sustainable", "limit": 20},
    ).json()["rows"]
    values = [r["points_vs_sustainable"] for r in rows]
    assert values == sorted(values, reverse=True)


# ---- What Changed feed (needs feed.detect --write and the dbt feed model built)


@pytest.fixture(scope="module")
def feed(client):
    rows = client.get("/feed", params={"limit": 200}).json()
    if not rows:
        pytest.skip("no feed events in the newest season")
    return rows


def test_feed_shows_cards_best_first(client, feed):
    from datetime import date, timedelta

    assert all(e["merged_into"] is None for e in feed)
    # a change that grew is shown once, as its newest card
    assert all(e["state"] != "grown" for e in feed)
    scores = [e["score"] for e in feed]
    assert scores == sorted(scores, reverse=True)
    newest = max(date.fromisoformat(e["last_seen"]) for e in feed)
    assert all(date.fromisoformat(e["first_seen"]) > newest - timedelta(days=7) for e in feed)


def test_feed_filters(client, feed):
    team_id = feed[0]["team_id"]
    by_team = client.get("/feed", params={"team_id": team_id}).json()
    assert by_team and all(e["team_id"] == team_id for e in by_team)
    kind = feed[0]["change_type"]
    by_type = client.get("/feed", params={"change_type": kind}).json()
    assert by_type and all(e["change_type"] == kind for e in by_type)
    assert client.get("/feed", params={"change_type": "nonsense"}).status_code == 422


def test_feed_event_page(client, feed):
    e = client.get(f"/feed/events/{feed[0]['event_id']}").json()
    assert e["event_id"] == feed[0]["event_id"]
    # shown this week, so its share image was drawn
    assert e["has_card"] is True
    assert client.get("/feed/events/p1-role-up-20000101").status_code == 404
    assert client.get(f"/feed/events/{'x' * 81}").status_code == 422


def test_feed_player_and_team_events(client, feed):
    player = next((e for e in feed if e["entity_type"] == "player"), None)
    if player:
        rows = client.get(f"/feed/players/{player['entity_id']}").json()
        assert player["event_id"] in {e["event_id"] for e in rows}
        firsts = [e["first_seen"] for e in rows]
        assert firsts == sorted(firsts, reverse=True)
    team = client.get(f"/feed/teams/{feed[0]['team_id']}").json()
    assert team and all(e["team_id"] == feed[0]["team_id"] for e in team)
