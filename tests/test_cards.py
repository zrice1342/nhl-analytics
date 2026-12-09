"""Share cards (cards/): drawn from fixture data, no database needed.

Snapshots: tests/snapshots/cards.json holds the SHA-256 of every fixture card's pixels. A layout
change fails test_snapshots on purpose; look at the new images, then accept them with

    UPDATE_SNAPSHOTS=1 uv run pytest tests/test_cards.py
"""

import hashlib
import io
import json
import os
import re
from datetime import date
from pathlib import Path

import pytest
from PIL import Image

from cards import data, templates
from cards.data import ranks

SNAPSHOTS = Path(__file__).parent / "snapshots" / "cards.json"
AS_OF = date(2026, 12, 3)
TEAM_KEYS = ["gd_xg_5v5", "gd_xg_special", "gd_xg_other", "gd_finishing", "gd_goaltending",
             "gd_empty_net", "goal_diff"]  # fmt: skip


def team(team_id, abbrev, parts, unexplained=0.0, rank=5):
    names = ["gd_xg_5v5", "gd_xg_special", "gd_xg_other", "gd_finishing", "gd_goaltending",
             "gd_empty_net"]  # fmt: skip
    row = dict(zip(names, parts, strict=True))
    return {
        "team_id": team_id, "abbrev": abbrev, "season": 20262027, "as_of": AS_OF, "gp": 31,
        **row, "gd_unexplained": unexplained,
        "goal_diff": round(sum(parts) + unexplained),
        "ranks": dict.fromkeys(TEAM_KEYS, rank),
    }  # fmt: skip


TEAMS = [
    team(22, "EDM", [-5.9, 1.7, -1.8, 22.4, 3.6, 5.0], rank=4),
    team(6, "BOS", [8.2, -3.1, 0.4, -6.0, 12.7, -1.0], unexplained=-1.2, rank=12),
    team(28, "SJS", [-21.5, -8.0, -2.2, -4.1, -9.9, -3.0], rank=31),
]


def goalie(pid, name, abbrev, gsax, tiers, starts, qs_extreme=False):
    return {
        "player_id": pid, "name": name, "abbrev": abbrev, "season": 20262027, "as_of": AS_OF,
        "gp": len(starts) + 1, "starts": len(starts), "wins": 14, "losses": 8, "ot_losses": 3,
        "gsax": gsax, "gsax_rank": 3, "n_goalies": 51, "xga_per60": 2.71, "xga_rank": 37,
        "gsax_low": tiers[0], "gsax_med": tiers[1], "gsax_high": tiers[2],
        "fa_low": 434, "fa_med": 453, "fa_high": 165,
        "quality_starts": sum(1 for g, _ in starts if g > 0), "quality_start_pct": 0.6,
        "really_bad_starts": sum(1 for _, bad in starts if bad), "qs_extreme": qs_extreme,
        "start_list": starts,
    }  # fmt: skip


STARTS = [(1.2, False), (-2.5, True), (0.4, False), (3.1, False), (-0.8, False)] * 5
GOALIES = [
    goalie(8482661, "Jesper Wallstedt", "MIN", 13.1, (2.7, -3.7, 14.1), STARTS, qs_extreme=True),
    goalie(8476945, "Connor Hellebuyck", "WPG", 6.0, (4.0, 1.5, 0.5), STARTS[:18]),
    goalie(8479406, "Filip Gustavsson", "MIN", -7.4, (-1.0, -2.4, -4.0), STARTS[:12]),
]


def breakdown(baseline, split=True, **over):
    b = {
        "baseline_type": baseline, "position_group": "F", "gp": 22, "gp_all": 31,
        "baseline_points": 26.8, "baseline_en_points": 2.6, "actual_points": 46.0,
        "en_points": 4.0, "sustainable_points": 26.2, "contrib_toi": 4.0,
        "contrib_chances": -4.9, "contrib_finishing": 15.9, "finish_split": split,
        "contrib_finish_own": 1.5 if split else None, "contrib_finish_tm": 14.4 if split else None,
        "luck_finish_own": 1.5, "contrib_ipp": 4.1, "luck_ipp": 3.9, "contrib_en": 1.4,
        "toi_per_gp_now": 21.4,
    }  # fmt: skip
    b.update(over)
    return b


PLAYERS = [
    {"player_id": 8478402, "name": "Connor McDavid", "position": "C", "abbrev": "EDM",
     "breakdown": breakdown("normal")},
    {"player_id": 8480069, "name": "Cale Makar", "position": "D", "abbrev": "COL",
     "breakdown": breakdown("position", position_group="D", gp=24, gp_all=24, contrib_en=0.0,
                            baseline_points=10.2, contrib_toi=0.0, toi_per_gp_now=24.6,
                            baseline_en_points=0.2, actual_points=24.0,
                            en_points=0.0, sustainable_points=16.8)},
    {"player_id": 8477492, "name": "Nathan MacKinnon", "position": "C", "abbrev": "COL",
     "breakdown": breakdown("normal", split=False, contrib_finishing=-3.0, luck_finish_own=-1.0,
                            actual_points=31.0, en_points=1.0,
                            contrib_toi=1.0, contrib_chances=4.0, contrib_ipp=-0.4, luck_ipp=-0.4,
                            contrib_en=-1.6)},
]  # fmt: skip
for p in PLAYERS:
    p.update(season=20262027, as_of=AS_OF)


def fake_headshot() -> bytes:
    """A stand-in for an NHL headshot: a transparent PNG with a head and shoulders."""
    from PIL import ImageDraw

    img = Image.new("RGBA", (336, 336), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse((118, 60, 218, 180), fill=(224, 184, 150, 255))
    d.rounded_rectangle((60, 190, 276, 336), radius=60, fill=(252, 76, 2, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# McDavid's card has a photo; the others draw the team disc, as when a photo is missing
PLAYERS[0]["headshot"] = fake_headshot()


def event(event_id, change_type, direction, metric, before, after, text, series=(), **over):
    e = {
        "event_id": event_id, "entity_type": "player", "entity_name": "Jake McCabe",
        "team_abbrev": "TOR", "season": 20262027, "change_type": change_type,
        "direction": direction, "metric": metric, "before": before, "after": after,
        "rarity_pct": 99.3, "first_seen": AS_OF, "window_start": date(2026, 11, 12),
        "card_text": text, "detail": {"series": [list(p) for p in series]},
    }  # fmt: skip
    e.update(over)
    return e


TOI_SERIES = [(f"2026-11-{d:02d}", v) for d, v in
              [(4, 860), (6, 875), (8, 870), (10, 880), (12, 905), (15, 950), (18, 990),
               (20, 1020), (22, 1050), (25, 1070), (27, 1090), (30, 1105)]] + [("2026-12-03", 1118.1)]  # fmt: skip
EVENTS = [
    event("p8476931-role-up-20261203", "role", "up", "toi5", 872.09, 1118.1,
          "Up to 18:38 a night at 5v5 over his last 10, from 14:32.", TOI_SERIES),
    event("p8477402-streak-hot-20261202", "streak", "hot", "points", None, 7,
          "Points in 7 straight games.", entity_name="Pavel Buchnevich", team_abbrev="STL",
          rarity_pct=95.0),
    event("t10-lines-new-20261203", "lines", "new", "lines", None, None,
          "New top line over the last 5: N. Paul, J. Roslovic and A. Matthews. "
          "Before: J. Roslovic, A. Matthews and E. Cowan.",
          entity_type="team", entity_name="TOR", rarity_pct=95.0,
          detail={"lines_now": [1, 2, 3], "lines_before": [2, 3, 4],
                  "lines_now_names": ["Nick Paul", "Jack Roslovic", "Auston Matthews"],
                  "lines_before_names": ["Jack Roslovic", "Auston Matthews", "Easton Cowan"]}),
]  # fmt: skip

CASES = (
    [("team", t["team_id"], t, templates.team_card) for t in TEAMS]
    + [("goalie", g["player_id"], g, templates.goalie_card) for g in GOALIES]
    + [("player", p["player_id"], p, templates.player_card) for p in PLAYERS]
    + [("event", e["event_id"], e, templates.event_card) for e in EVENTS]
)


@pytest.mark.parametrize("fmt", ["og", "portrait"])
@pytest.mark.parametrize(("kind", "entity_id", "row", "render"), CASES)
def test_card_size_and_determinism(kind, entity_id, row, render, fmt):
    png, headline = render(row, fmt)
    img = Image.open(io.BytesIO(png))
    assert img.format == "PNG"
    assert img.size == {"og": (1200, 630), "portrait": (1080, 1350)}[fmt]
    # same inputs, same bytes: the upload skips unchanged cards
    assert render(row, fmt)[0] == png
    assert headline.endswith(".")


def test_no_text_under_24px_on_the_link_preview():
    og = templates.FORMATS["og"]
    assert min(og.top, og.head, og.label, og.foot) >= 24
    # the goalie strip's shot counts are the smallest text
    assert round(og.label * 0.92) >= 24


@pytest.mark.parametrize(("kind", "entity_id", "row", "render"), CASES)
def test_headline_is_short(kind, entity_id, row, render):
    _, headline = render(row, "og")
    words = [w for w in headline.split() if not re.search(r"\d", w)]
    # the player headline spells its reason out ("...being in on more of the goals scored
    # while he’s on the ice"): 23 words at the longest
    assert len(words) <= 24


def test_team_headline_names_the_largest_part():
    assert templates.team_headline(TEAMS[0]) == "Finishing has added 22.4 goals, 4th in the NHL."
    assert templates.team_headline(TEAMS[2]).startswith("5v5 play has cost 21.5 goals")


def test_goalie_headline():
    assert templates.goalie_headline(GOALIES[0]).endswith("Quality start in 15 of 25.")
    assert templates.goalie_headline(GOALIES[1]).endswith("Most of it on low-danger shots.")
    # -4.0 of -7.4 is 54%: half, not most
    assert templates.goalie_headline(GOALIES[2]).endswith(
        "Half of the shortfall on high-danger shots."
    )
    # Hofer's case from the chart review: +6.6 of +13.2 is exactly half
    hofer = dict(GOALIES[1], gsax=13.2, gsax_low=6.6, gsax_med=3.6, gsax_high=3.0)
    assert templates.goalie_headline(hofer).endswith("Half of it on low-danger shots.")
    spread = dict(GOALIES[1], gsax=9.0, gsax_low=3.5, gsax_med=3.0, gsax_high=2.5)
    assert templates.goalie_headline(spread).endswith("The biggest part on low-danger shots.")


def test_player_headline_matches_the_page():
    rows = templates.player_rows(PLAYERS[0]["breakdown"], "His 2024–26 pace")
    # McDavid's fixture covers 22 of his 31 games: the headline says so
    assert templates.player_headline(PLAYERS[0]["breakdown"], rows) == (
        "In 22 of 31 games: 20.6 points above his usual pace, mostly from his linemates’ shooting."
    )
    assert rows[-1].label == "Actual points (22 GP)"
    assert rows[1].explain == (
        "4 more points than usual, from playing more minutes. Power-play minutes count the most."
    )
    assert rows[2].explain.startswith("4.9 fewer points than usual, from his team getting fewer")
    assert templates._value_text(rows[1]) == "+4.0 pts"
    assert templates._value_text(rows[0]) == "29.4"
    # MacKinnon's biggest bar is chances; no jargon in any headline
    mack = templates.player_rows(PLAYERS[2]["breakdown"], "His 2024–26 pace")
    assert templates.player_headline(PLAYERS[2]["breakdown"], mack).endswith(
        "mostly from his team getting more chances with him on the ice."
    )
    full = dict(PLAYERS[0]["breakdown"], gp=31)
    rows = templates.player_rows(full, "His 2024–26 pace")
    assert templates.player_headline(full, rows).startswith("20.6 points above")
    assert rows[-1].label == "Actual points"


def test_event_headline_is_the_first_sentence():
    # "N. Paul" is an initial, not the end of a sentence
    assert templates.event_headline(EVENTS[2]) == (
        "New top line over the last 5: N. Paul, J. Roslovic and A. Matthews."
    )
    assert templates.event_figures(EVENTS[0]) == ("14:32", "18:38", "5v5 ice time a game")


def test_ranks_share_ties():
    rows = [{"id": 1, "v": 5}, {"id": 2, "v": 9}, {"id": 3, "v": 5}]
    assert ranks(rows, "v", "id") == {2: 1, 1: 2, 3: 2}


def pixel_hash(png):
    """Hash the decoded image, not the PNG bytes: zlib builds differ across platforms, so the
    same pixels compress to different files on Windows and on the Linux CI runner."""
    img = Image.open(io.BytesIO(png))
    return hashlib.sha256(f"{img.mode} {img.size}".encode() + img.tobytes()).hexdigest()


def test_snapshots():
    got = {}
    for kind, entity_id, row, render in CASES:
        for fmt in ("og", "portrait"):
            got[f"{kind}/{entity_id}/{fmt}"] = pixel_hash(render(row, fmt)[0])
    if os.environ.get("UPDATE_SNAPSHOTS"):
        SNAPSHOTS.parent.mkdir(exist_ok=True)
        SNAPSHOTS.write_text(json.dumps(got, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    assert got == json.loads(SNAPSHOTS.read_text(encoding="utf-8"))


def test_position_card_only_when_the_page_can_toggle():
    # rows as the query returns them: per player, his own normal first
    rows = [
        {"player_id": 1, "baseline_type": "normal"},
        {"player_id": 1, "baseline_type": "position"},
        {"player_id": 2, "baseline_type": "position"},  # no prior seasons: position only
    ]
    for r in rows:
        r.update(name="X", position="C", abbrev="CAR", headshot_url=None)

    class Conn:
        def execute(self, *_):
            return self

        def fetchall(self):
            return rows

    got = [(p["card_id"], p["main"]) for p in data.players(Conn(), 20262027, AS_OF)]
    assert got == [("1", True), ("1-position", False), ("2", True)]
