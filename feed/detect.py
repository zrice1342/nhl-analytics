"""What Changed: rare swings in players' and teams' recent games, as short cards.

Each night this replays the newest season one game at a time, compares every player's
and team's last 10 games with their games before, keeps only swings that are historically
rare, and follows each change through its life (new -> active -> ended). Replaying from
the start every night needs no saved state, gives the same feed for the same data, and is
also the test harness: --replay runs it over a completed season and reports how many
cards a day it would have shown.

    uv run python -m feed.detect                  # detect, print a summary
    uv run python -m feed.detect --write          # ...and write feed.change_events
    uv run python -m feed.detect --replay 20252026  # card counts per day for a season

Change types (thresholds in feed/config.py):
    role       5v5 TOI per game up/down 2:00+, or power-play share crossing 30% <-> 50%
    lines      top linemates (shared 5v5 TOI) in the last 5 games differ from the 10 before
    play       5v5 xGF%, xGF/60 or xGA/60 swing at or above the rarity cutoff
    finishing  goals minus expected goals over the last 10, rare either way
    streak     active point streak 7+ or drought 10+ (players above 0.5 P/GP)
    goalie     a team's starter share or goalies' GSAx over its last 10, rare either way
    absence    a player has missed 3+ straight team games (never with a reason)

Rarity: every 10-game-vs-baseline swing of each metric in the completed seasons, grouped
by position and 5v5 ice time (feed.swing_reference). A swing's rarity is its percentile
in that set; 95 = bigger than 95% of 10-game stretches.
"""

import argparse
import json
import math
import os
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date

import numpy as np
import pandas as pd
import psycopg
from psycopg.rows import dict_row

from feed import config as C

WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@127.0.0.1:5433/warehouse")

PLAYER_GAMES = """
    select
        s.player_id, s.game_id, s.game_date, s.season, s.team_id, s.is_forward, s.has_shift_data,
        sum(s.toi_seconds) filter (where s.state = '5v5')   as toi5,
        sum(s.toi_seconds) filter (where s.state = 'pp')    as pp_toi,
        sum(s.onice_xgf) filter (where s.state = '5v5')     as xgf5,
        sum(s.onice_xga) filter (where s.state = '5v5')     as xga5,
        sum(s.g)                                            as g,
        sum(s.ixg)                                          as ixg,
        max(k.points)                                       as points,
        max(t.pp_toi_seconds)                               as team_pp_toi
    from analytics_marts.fct_skater_game_state s
    join analytics_marts.fct_skater_game_stats k using (game_id, player_id)
    left join analytics_marts.fct_team_game_situational t
        on t.game_id = s.game_id and t.team_id = s.team_id
    where s.game_type = 2
    group by 1, 2, 3, 4, 5, 6, 7
    order by s.player_id, s.game_date, s.game_id
"""

TEAM_GAMES = """
    select
        t.team_id, t.game_id, g.game_date, t.season, g.has_shift_data,
        t.xgf_5v5, t.xga_5v5, t.toi_5v5_seconds as toi5,
        coalesce(x.gsax, 0) as gsax,
        s.player_id as starter_id
    from analytics_marts.fct_team_game_situational t
    join analytics_marts.dim_games g using (game_id)
    left join (
        select game_id, team_id, sum(xga - goals_against) as gsax
        from analytics_marts.fct_goalie_game_xg
        group by 1, 2
    ) x on x.game_id = t.game_id and x.team_id = t.team_id
    left join analytics_marts.fct_goalie_starts s
        on s.game_id = t.game_id and s.team_id = t.team_id
    where t.game_type = 2
    order by t.team_id, g.game_date, t.game_id
"""

PAIRS = """
    select p.game_id, p.player_id, p.teammate_id, p.toi_seconds
    from analytics_marts.fct_skater_pair_game_5v5 p
    join analytics_marts.dim_games g using (game_id)
    where g.game_type = 2 and g.season = any(%s)
"""

NAMES = """
    select player_id, player_name, full_name from analytics_marts.dim_players
"""

TEAMS = "select team_id, abbrev from analytics_marts.dim_teams"


# ======================================================================== windows


@dataclass
class Window:
    """One entity as of one of its games: everything the rules need."""

    entity_type: str  # player / team
    entity_id: int
    season: int
    idx: int  # the entity's game number this season (the lifecycle clock)
    game_date: date
    team_id: int
    group: str  # reference group: F / D / T
    band: int  # 5v5 ice-time band (players)
    families: set = field(default_factory=set)  # rule families evaluable here
    metrics: dict = field(default_factory=dict)  # name -> (before, after, swing)
    extra: dict = field(default_factory=dict)


def _band(group: str, toi5_min_per_gp: float) -> int:
    edges = C.TOI_BANDS[group]
    return sum(1 for e in edges[1:] if toi5_min_per_gp >= e)


def _share(f: float, a: float) -> float | None:
    return f / (f + a) if f + a > 0 else None


def _per60(x: float, toi_s: float) -> float | None:
    return 3600 * x / toi_s if toi_s > 0 else None


def _top_partners(pairs: dict, games: list[int], own_toi: float, n: int) -> tuple | None:
    """The n teammates with the most shared 5v5 time over these games, each with at least
    LINES_MIN_SHARE of his own 5v5 time; None when fewer than n qualify."""
    shared: Counter = Counter()
    for gid in games:
        shared.update(pairs.get(gid, {}))
    top = [t for t, s in shared.most_common(n) if own_toi > 0 and s >= C.LINES_MIN_SHARE * own_toi]
    return tuple(sorted(top)) if len(top) == n else None


def player_windows(games: pd.DataFrame, pairs: dict) -> list[Window]:
    """Windows for one player-season (games in date order)."""
    out: list[Window] = []
    g = games.reset_index(drop=True)
    group = "F" if g["is_forward"].mean() >= 0.5 else "D"
    points = g["points"].to_numpy()
    shift = g[g["has_shift_data"]].reset_index()  # 'index' = position in g
    pos_in_shift = {int(r["index"]): i for i, r in shift.iterrows()}
    run = 0  # +n point streak / -n drought
    for k in range(len(g)):
        row = g.iloc[k]
        run = (run + 1 if run > 0 else 1) if points[k] > 0 else (run - 1 if run < 0 else -1)
        w = Window("player", int(row["player_id"]), int(row["season"]), k + 1,
                   row["game_date"], int(row["team_id"]), group, 0)  # fmt: skip
        ppg = points[: k + 1].sum() / (k + 1)
        w.extra.update(run=run, ppg=ppg)
        w.families.add("streak")

        if k + 1 >= C.RECENT_GAMES:
            last = g.iloc[k + 1 - C.RECENT_GAMES : k + 1]
            gl, xl = float(last["g"].sum()), float(last["ixg"].sum())
            w.metrics["finishing"] = (None, (gl, xl), gl - xl)
            w.families.add("finishing")

        m = pos_in_shift.get(k)
        if m is not None and m + 1 >= C.RECENT_GAMES + C.MIN_BASELINE_GP:
            recent = shift.iloc[m + 1 - C.RECENT_GAMES : m + 1]
            base = shift.iloc[: m + 1 - C.RECENT_GAMES]
            if base["toi5"].sum() >= C.MIN_BASELINE_TOI_5V5_MIN * 60:
                w.band = _band(group, base["toi5"].mean() / 60)
                rt, bt = recent["toi5"].mean(), base["toi5"].mean()
                w.metrics["toi5"] = (bt, rt, rt - bt)
                if recent["team_pp_toi"].sum() > 0 and base["team_pp_toi"].sum() > 0:
                    rp = recent["pp_toi"].sum() / recent["team_pp_toi"].sum()
                    bp = base["pp_toi"].sum() / base["team_pp_toi"].sum()
                    w.metrics["pp_share"] = (bp, rp, rp - bp)
                w.families.add("role")
                rs = _share(recent["xgf5"].sum(), recent["xga5"].sum())
                bs = _share(base["xgf5"].sum(), base["xga5"].sum())
                if rs is not None and bs is not None:
                    w.metrics["xgf_pct"] = (bs, rs, rs - bs)
                for name, col in (("xgf60", "xgf5"), ("xga60", "xga5")):
                    r = _per60(recent[col].sum(), recent["toi5"].sum())
                    b = _per60(base[col].sum(), base["toi5"].sum())
                    if r is not None and b is not None:
                        w.metrics[name] = (b, r, r - b)
                w.families.add("play")
        if m is not None and m + 1 >= C.LINES_RECENT + C.LINES_BEFORE:
            n = 2 if group == "F" else 1
            now_games = shift.iloc[m + 1 - C.LINES_RECENT : m + 1]
            before_games = shift.iloc[
                m + 1 - C.LINES_RECENT - C.LINES_BEFORE : m + 1 - C.LINES_RECENT
            ]
            mates = pairs.get(int(row["player_id"]), {})
            now = _top_partners(mates, list(now_games["game_id"]), now_games["toi5"].sum(), n)
            before = _top_partners(
                mates, list(before_games["game_id"]), before_games["toi5"].sum(), n
            )
            w.families.add("lines")
            if now and before and now != before:
                w.extra.update(lines_now=now, lines_before=before)
        out.append(w)
    return out


def team_windows(
    games: pd.DataFrame, last_season: pd.DataFrame | None, pairs_by_team: dict
) -> list[Window]:
    out: list[Window] = []
    g = games.reset_index(drop=True)
    for j in range(len(g)):
        row = g.iloc[j]
        w = Window("team", int(row["team_id"]), int(row["season"]), j + 1, row["game_date"],
                   int(row["team_id"]), "T", 0)  # fmt: skip
        n = j + 1
        if n >= C.RECENT_GAMES:
            recent = g.iloc[n - C.RECENT_GAMES : n]
            # until a team has played 20 games, its "before" is last season
            base = (
                g.iloc[: n - C.RECENT_GAMES]
                if n >= C.TEAM_MIN_GAMES_FOR_OWN_BASELINE
                else last_season
            )
            rshift = recent[recent["has_shift_data"]]
            if base is not None and len(base) and len(rshift) >= C.RECENT_GAMES // 2:
                bshift = base[base["has_shift_data"]]
                rs, bs = (
                    _share(rshift["xgf_5v5"].sum(), rshift["xga_5v5"].sum()),
                    _share(bshift["xgf_5v5"].sum(), bshift["xga_5v5"].sum()),
                )
                if rs is not None and bs is not None:
                    w.metrics["xgf_pct"] = (bs, rs, rs - bs)
                for name, col in (("xgf60", "xgf_5v5"), ("xga60", "xga_5v5")):
                    r = _per60(rshift[col].sum(), rshift["toi5"].sum())
                    b = _per60(bshift[col].sum(), bshift["toi5"].sum())
                    if r is not None and b is not None:
                        w.metrics[name] = (b, r, r - b)
                w.families.add("play")
            # goalies: last 10 games' GSAx, and the usual starter's share of starts
            w.metrics["gsax10"] = (None, None, float(recent["gsax"].sum()))
            if base is not None and len(base) >= C.RECENT_GAMES:
                starters = base["starter_id"].dropna()
                if len(starters):
                    usual = int(starters.mode().sort_values().iloc[0])
                    b = (starters == usual).mean()
                    r = (recent["starter_id"] == usual).mean()
                    others = recent["starter_id"][recent["starter_id"] != usual].dropna()
                    w.metrics["starter_share"] = (b, r, r - b)
                    w.extra.update(
                        usual_starter=usual,
                        usual_starts=int((recent["starter_id"] == usual).sum()),
                        other_starter=int(others.mode().sort_values().iloc[0])
                        if len(others)
                        else None,
                        other_starts=int(others.value_counts().iloc[0]) if len(others) else 0,
                    )
            w.families.add("goalie")
        # top line: the busiest forward's two most frequent linemates, now vs before
        if n >= C.LINES_RECENT + C.LINES_BEFORE:
            now_ids = list(g.iloc[n - C.LINES_RECENT : n]["game_id"])
            before_ids = list(
                g.iloc[n - C.LINES_RECENT - C.LINES_BEFORE : n - C.LINES_RECENT]["game_id"]
            )
            now, before = _top_line(pairs_by_team, now_ids), _top_line(pairs_by_team, before_ids)
            w.families.add("lines")
            if now and before and set(now) != set(before):
                w.extra.update(lines_now=now, lines_before=before)
        out.append(w)
    return out


def _top_line(pairs_by_team: dict, game_ids: list[int]) -> tuple | None:
    """The forward trio with the most shared 5v5 time: the forward with the most time with
    teammates, plus his two most frequent linemates."""
    shared: dict[int, Counter] = defaultdict(Counter)
    for gid in game_ids:
        for (p, t), s in pairs_by_team.get(gid, {}).items():
            shared[p][t] += s
    if not shared:
        return None
    anchor = max(sorted(shared), key=lambda p: sum(shared[p].values()))
    mates = [t for t, _ in shared[anchor].most_common(2)]
    return tuple(sorted([anchor, *mates])) if len(mates) == 2 else None


# ======================================================================== rarity

REFERENCE_METRICS = {
    "player": ("toi5", "pp_share", "xgf_pct", "xgf60", "xga60", "finishing"),
    "team": ("xgf_pct", "xgf60", "xga60", "gsax10", "starter_share"),
}
QUANTILES = np.linspace(0, 1, 1001)


def build_reference(windows: list[Window]) -> pd.DataFrame:
    """Percentiles of |swing| per metric, position group and ice-time band."""
    rows = []
    for w in windows:
        for metric, (_, _, swing) in w.metrics.items():
            if swing is not None and not math.isnan(swing):
                rows.append((metric, w.group, w.band, abs(swing)))
    df = pd.DataFrame(rows, columns=["metric", "grp", "band", "swing"])
    out = []
    for (metric, grp, band), s in df.groupby(["metric", "grp", "band"]):
        out.append(
            {
                "metric": metric, "grp": grp, "band": int(band), "n": len(s),
                "quantiles": [round(float(q), 6) for q in np.quantile(s["swing"], QUANTILES)],
            }
        )  # fmt: skip
    return pd.DataFrame(out)


class Rarity:
    def __init__(self, ref: pd.DataFrame):
        self.q = {(r.metric, r.grp, r.band): np.array(r.quantiles) for r in ref.itertuples()}

    def __call__(self, metric: str, w: Window, swing: float) -> float:
        q = self.q.get((metric, w.group, w.band))
        if q is None:
            q = self.q.get((metric, w.group, 0))
        if q is None:
            return 0.0
        # share of past swings smaller than this one, 0-100
        return float(np.interp(abs(swing), q, QUANTILES * 100, left=0, right=100))


def level_of(value: float, levels: tuple) -> int:
    return sum(1 for cut in levels if value >= cut)


# ======================================================================== rules


@dataclass
class Candidate:
    change_type: str
    direction: str
    metric: str
    before: object
    after: object
    rarity: float
    level: int


def candidates(w: Window, rarity: Rarity) -> dict[tuple, Candidate]:
    out: dict[tuple, Candidate] = {}

    def add(c: Candidate) -> None:
        out[(c.change_type, c.direction)] = c

    m = w.metrics
    if w.entity_type == "player":
        if "role" in w.families:
            b, a, s = m["toi5"]
            if abs(s) >= C.ROLE_TOI_SWING_SECONDS:
                add(Candidate("role", "up" if s > 0 else "down", "toi5", b, a, rarity("toi5", w, s),
                              level_of(abs(s), C.ROLE_TOI_LEVELS)))  # fmt: skip
            if "pp_share" in m:
                b, a, s = m["pp_share"]
                if b < C.PP_SHARE_LOW and a > C.PP_SHARE_HIGH:
                    add(Candidate("role", "pp_up", "pp_share", b, a, rarity("pp_share", w, s), 1))
                elif b > C.PP_SHARE_HIGH and a < C.PP_SHARE_LOW:
                    add(Candidate("role", "pp_down", "pp_share", b, a, rarity("pp_share", w, s), 1))
        if "finishing" in w.families:
            _, (gl, xl), s = m["finishing"]
            r = rarity("finishing", w, s)
            if r >= C.RARITY_CUTOFF:
                add(Candidate("finishing", "hot" if s > 0 else "cold", "finishing", xl, gl, r,
                              level_of(r, C.RARITY_LEVELS)))  # fmt: skip
        if "streak" in w.families and w.extra["ppg"] >= C.STREAK_MIN_POINTS_PER_GP:
            run = w.extra["run"]
            if run >= C.STREAK_MIN_POINT_STREAK:
                add(
                    Candidate(
                        "streak", "hot", "points", None, run, 95.0, level_of(run, C.STREAK_LEVELS)
                    )
                )
            elif -run >= C.STREAK_MIN_DROUGHT:
                add(
                    Candidate(
                        "streak",
                        "cold",
                        "points",
                        None,
                        -run,
                        95.0,
                        level_of(-run, C.DROUGHT_LEVELS),
                    )
                )
    if "play" in w.families:
        # the rarest of the three 5v5 swings speaks for all of them
        best = None
        for metric in ("xgf_pct", "xgf60", "xga60"):
            if metric in m:
                b, a, s = m[metric]
                r = rarity(metric, w, s)
                if r >= C.RARITY_CUTOFF and (best is None or r > best.rarity):
                    better = s < 0 if metric == "xga60" else s > 0
                    best = Candidate("play", "better" if better else "worse", metric, b, a, r,
                                     level_of(r, C.RARITY_LEVELS))  # fmt: skip
        if best:
            add(best)
    if "lines" in w.families and "lines_now" in w.extra:
        add(
            Candidate(
                "lines", "new", "lines", w.extra["lines_before"], w.extra["lines_now"], 95.0, 1
            )
        )
    if w.entity_type == "team" and "goalie" in w.families:
        if "starter_share" in m:
            b, a, s = m["starter_share"]
            r = rarity("starter_share", w, s)
            if r >= C.RARITY_CUTOFF:
                add(Candidate("goalie", "share_up" if s > 0 else "share_down", "starter_share", b, a, r,
                              level_of(r, C.RARITY_LEVELS)))  # fmt: skip
        _, _, s = m["gsax10"]
        r = rarity("gsax10", w, s)
        if r >= C.RARITY_CUTOFF:
            add(Candidate("goalie", "gsax_up" if s > 0 else "gsax_down", "gsax10", None, s, r,
                          level_of(r, C.RARITY_LEVELS)))  # fmt: skip
    return out


FAMILY_OF = {"role": "role", "finishing": "finishing", "streak": "streak", "play": "play",
             "lines": "lines", "goalie": "goalie", "absence": "absence"}  # fmt: skip


# ======================================================================== lifecycle


@dataclass
class Event:
    event_id: str
    entity_type: str
    entity_id: int
    team_id: int
    season: int
    change_type: str
    direction: str
    metric: str
    before: object
    after: object
    rarity_pct: float
    level: int
    first_seen: date
    last_seen: date
    first_idx: int
    ended: date | None = None
    state: str = "active"  # active / ended / grown (replaced by a bigger announcement)
    window_start: date | None = None
    importance: float = 1.0
    extra: dict = field(default_factory=dict)
    merged_into: str | None = None
    capped: bool = False


def run_lifecycle(
    windows: list[Window], rarity: Rarity, importance: float, start_dates: dict
) -> list[Event]:
    """Walk one entity's windows in order; keys are (change type, direction)."""
    events: list[Event] = []
    open_: dict[tuple, Event] = {}
    ended_at: dict[tuple, int] = {}
    # each metric's trailing-10-game value game by game: the share card's sparkline
    history: dict[str, list] = defaultdict(list)
    for w in windows:
        for metric, (_, after, swing) in w.metrics.items():
            value = swing if metric in ("finishing", "gsax10") else after
            if isinstance(value, (int, float)) and not math.isnan(value):
                history[metric].append([w.game_date.isoformat(), round(float(value), 4)])
        found = candidates(w, rarity)
        families = {FAMILY_OF[f] for f in w.families}
        for key, c in found.items():
            ev = open_.get(key)
            if ev is None:
                last_end = ended_at.get(key)
                if last_end is not None and w.idx - last_end < C.RETRIGGER_GAMES:
                    continue
                ev = _new_event(w, c, importance, start_dates)
                ev.extra["series"] = history.get(c.metric, [])[-30:]
                events.append(ev)
                open_[key] = ev
            elif c.level > ev.level:
                # grew past the next cutoff: announce again
                ev.state = "grown"
                ev.ended = w.game_date
                ev = _new_event(w, c, importance, start_dates)
                ev.extra["series"] = history.get(c.metric, [])[-30:]
                events.append(ev)
                open_[key] = ev
            else:
                # the rarest 5v5 swing can be a different metric from day to day: only
                # numbers of the event's own metric update it (an xGF/60 of 3.03 must
                # never land in an xGF% event as "303%")
                if c.metric == ev.metric:
                    ev.after, ev.before = c.after, c.before
                    ev.rarity_pct = max(ev.rarity_pct, c.rarity)
            ev.last_seen = w.game_date
        # a change whose family was measured here and didn't fire has ended
        for key in [k for k in open_ if k[0] in families and k not in found]:
            ev = open_.pop(key)
            ev.state, ev.ended = "ended", w.game_date
            ended_at[key] = w.idx
    return events


def _new_event(w: Window, c: Candidate, importance: float, start_dates: dict) -> Event:
    boost = C.DISCRETE_BOOST if c.change_type in ("role", "lines") else 1.0
    prefix = "p" if w.entity_type == "player" else "t"
    return Event(
        event_id=f"{prefix}{w.entity_id}-{c.change_type}-{c.direction}-{w.game_date:%Y%m%d}",
        entity_type=w.entity_type, entity_id=w.entity_id, team_id=w.team_id, season=w.season,
        change_type=c.change_type, direction=c.direction, metric=c.metric, before=c.before,
        after=c.after, rarity_pct=round(c.rarity, 1), level=c.level, first_seen=w.game_date,
        last_seen=w.game_date, first_idx=w.idx,
        window_start=start_dates.get((w.entity_id, w.idx)),
        importance=importance * boost, extra=dict(w.extra),
    )  # fmt: skip


def absence_events(pg: pd.DataFrame, tg: pd.DataFrame, importance: dict) -> list[Event]:
    """Regulars missing 3+ straight games of the team they last played for."""
    events: list[Event] = []
    team_dates = {t: list(g["game_date"]) for t, g in tg.groupby("team_id")}
    for (pid, season), games in pg.groupby(["player_id", "season"]):
        played = list(games["game_date"])
        teams = list(games["team_id"])
        shift = games[games["has_shift_data"]]
        if len(played) < C.MIN_BASELINE_GP or shift["toi5"].mean() < C.ABSENCE_MIN_TOI_5V5_MIN * 60:
            continue
        ev = None
        for k, d in enumerate(played):
            if k + 1 < C.MIN_BASELINE_GP:
                continue
            nxt = played[k + 1] if k + 1 < len(played) else None
            dates = team_dates.get(teams[k], [])
            missed = [t for t in dates if t > d and (nxt is None or t < nxt)]
            if len(missed) >= C.ABSENCE_MIN_GAMES:
                start = missed[C.ABSENCE_MIN_GAMES - 1]
                ev = Event(
                    event_id=f"p{pid}-absence-out-{start:%Y%m%d}", entity_type="player",
                    entity_id=int(pid), team_id=int(teams[k]), season=int(season),
                    change_type="absence", direction="out", metric="games_missed", before=None,
                    after=len(missed), rarity_pct=90.0, level=1, first_seen=start,
                    last_seen=missed[-1], first_idx=k + 1, importance=importance.get(int(pid), 0.5),
                    ended=nxt, state="ended" if nxt else "active", window_start=missed[0],
                )  # fmt: skip
                events.append(ev)
    return events


# ======================================================================== text


def mmss(seconds: float) -> str:
    s = round(seconds)
    return f"{s // 60}:{s % 60:02d}"


def pct(x: float) -> str:
    return f"{100 * x:.0f}"


METRIC_WORDS = {
    "xgf_pct": ("Controlling {a}% of 5v5 chances over the last 10, {dir} from {b}%.", pct),
    "xgf60": ("Creating {a} expected goals per 60 at 5v5 over the last 10, {dir} from {b}.", lambda v: f"{v:.2f}"),
    "xga60": ("Allowing {a} expected goals per 60 at 5v5 over the last 10, {dir} from {b}.", lambda v: f"{v:.2f}"),
}  # fmt: skip

SHORT = {
    ("role", "up"): "more ice time", ("role", "down"): "less ice time",
    ("role", "pp_up"): "a bigger power-play role", ("role", "pp_down"): "a smaller power-play role",
    ("lines", "new"): "new linemates", ("play", "better"): "better 5v5 results",
    ("play", "worse"): "worse 5v5 results", ("finishing", "hot"): "hot finishing",
    ("finishing", "cold"): "cold finishing", ("streak", "hot"): "a point streak",
    ("streak", "cold"): "a scoring drought", ("absence", "out"): "missed games",
}  # fmt: skip


def card_text(e: Event, names: dict[int, str]) -> str:
    """One or two sentences; every number comes from the event. Never a cause."""
    t, d = e.change_type, e.direction
    if t == "role" and d in ("up", "down"):
        return f"{'Up' if d == 'up' else 'Down'} to {mmss(e.after)} a night at 5v5 over his last 10, from {mmss(e.before)}."
    if t == "role":
        verb = "Now" if d == "pp_up" else "Down to"
        return f"{verb} {'on the ice for ' if d == 'pp_up' else ''}{pct(e.after)}% of his team’s power-play time over his last 10, from {pct(e.before)}%."
    if t == "lines":
        now = [names.get(p, str(p)) for p in e.after]
        before = [names.get(p, str(p)) for p in e.before]
        if e.entity_type == "team":
            return f"New top line over the last 5: {_and(now)}. Before: {_and(before)}."
        if len(now) == 1:
            return f"Now paired with {now[0]} after 10 games with {before[0]}."
        return f"Now playing with {_and(now)} after 10 games with {_and(before)}."
    if t == "play":
        template, fmt = METRIC_WORDS[e.metric]
        up = e.after > e.before
        return (
            template.format(a=fmt(e.after), b=fmt(e.before), dir="up" if up else "down")
            # "bigger than 100%" can't be: the top of the scale reads 99
            + f" A bigger swing than {min(math.floor(e.rarity_pct), 99)}% of 10-game stretches."
        )
    if t == "finishing":
        g, x = e.after, e.before
        return f"{g:.0f} goals on {x:.1f} expected over his last 10."
    if t == "streak":
        return (
            f"Points in {e.after} straight games."
            if d == "hot"
            else f"No points in {e.after} straight games."
        )
    if t == "goalie" and e.metric == "starter_share":
        usual = names.get(e.extra.get("usual_starter"), "The usual starter")
        if d == "share_down" and e.extra.get("other_starter"):
            other = names.get(e.extra["other_starter"], "Another goalie")
            return f"{other} has started {e.extra['other_starts']} of the last 10. {usual} started {pct(e.before)}% before."
        return f"{usual} has started {e.extra.get('usual_starts')} of the last 10, after {pct(e.before)}% of starts before."
    if t == "goalie":
        if e.after >= 0:
            return f"Goalies have saved {e.after:.1f} goals above expected over the last 10."
        return f"Goalies have allowed {-e.after:.1f} goals more than expected over the last 10."
    if t == "absence":
        return f"Has missed the last {e.after} games."
    return ""


def _and(names: list[str]) -> str:
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


# ======================================================================== orchestration


def load(conn, seasons: list[int]):
    pg = pd.DataFrame(conn.execute(PLAYER_GAMES).fetchall())
    tg = pd.DataFrame(conn.execute(TEAM_GAMES).fetchall())
    num = ["toi5", "pp_toi", "xgf5", "xga5", "g", "ixg", "points", "team_pp_toi"]
    pg[num] = pg[num].astype(float).fillna(0.0)
    tnum = ["xgf_5v5", "xga_5v5", "toi5", "gsax"]
    tg[tnum] = tg[tnum].astype(float).fillna(0.0)
    pairs = defaultdict(lambda: defaultdict(dict))  # player -> game -> {mate: toi}
    team_pairs = defaultdict(dict)  # game -> {(p, t): toi} (forwards only)
    forwards = set(
        zip(pg.loc[pg["is_forward"], "game_id"], pg.loc[pg["is_forward"], "player_id"], strict=True)
    )
    team_of = dict(
        zip(zip(pg["game_id"], pg["player_id"], strict=True), pg["team_id"], strict=True)
    )
    for r in conn.execute(PAIRS, (seasons,)).fetchall():
        pairs[r["player_id"]][r["game_id"]][r["teammate_id"]] = r["toi_seconds"]
        if (r["game_id"], r["player_id"]) in forwards:
            team_id = team_of.get((r["game_id"], r["player_id"]))
            team_pairs[(team_id, r["game_id"])][(r["player_id"], r["teammate_id"])] = r[
                "toi_seconds"
            ]
    names = {r["player_id"]: r["player_name"] for r in conn.execute(NAMES).fetchall()}
    full = {r["player_id"]: r["full_name"] for r in conn.execute(NAMES).fetchall()}
    abbrevs = {r["team_id"]: r["abbrev"] for r in conn.execute(TEAMS).fetchall()}
    return pg, tg, pairs, team_pairs, names, full, abbrevs


def all_windows(season: int, pg, tg, pairs, team_pairs) -> tuple[list[list[Window]], dict, dict]:
    """Windows per entity for one season, the players' importance, and window start dates."""
    per_entity: list[list[Window]] = []
    importance: dict[int, float] = {}
    starts: dict = {}
    for pid, games in pg[pg["season"] == season].groupby("player_id"):
        games = games.sort_values(["game_date", "game_id"])
        ws = player_windows(games, pairs.get(pid, {}))
        per_entity.append(ws)
        shift = games[games["has_shift_data"]]
        toi = shift["toi5"].mean() / 60 if len(shift) else 0
        importance[int(pid)] = min(1.0, max(0.2, (toi or 0) / C.FULL_IMPORTANCE_TOI_5V5_MIN))
        dates = list(games["game_date"])
        for i in range(len(dates)):
            starts[(int(pid), i + 1)] = dates[max(0, i + 1 - C.RECENT_GAMES)]
    for tid, games in tg[tg["season"] == season].groupby("team_id"):
        games = games.sort_values(["game_date", "game_id"])
        prev = tg[(tg["season"] == season - 10001) & (tg["team_id"] == tid)]
        tp = {gid: team_pairs.get((tid, gid), {}) for gid in games["game_id"]}
        per_entity.append(team_windows(games, prev if len(prev) else None, tp))
        dates = list(games["game_date"])
        for i in range(len(dates)):
            starts[(int(tid), i + 1)] = dates[max(0, i + 1 - C.RECENT_GAMES)]
    return per_entity, importance, starts


def detect_season(season, pg, tg, pairs, team_pairs, rarity, names) -> list[Event]:
    per_entity, importance, starts = all_windows(season, pg, tg, pairs, team_pairs)
    events: list[Event] = []
    for ws in per_entity:
        if not ws:
            continue
        imp = (
            importance.get(ws[0].entity_id, 0.5)
            if ws[0].entity_type == "player"
            else C.TEAM_IMPORTANCE
        )
        events += run_lifecycle(ws, rarity, imp, starts)
    events += absence_events(pg[pg["season"] == season], tg[tg["season"] == season], importance)
    merge_and_cap(events)
    for e in events:
        e.extra["text"] = card_text(e, names)
    return events


def announce_score(e: Event) -> float:
    return e.rarity_pct / 100 * e.importance


def merge_and_cap(events: list[Event]) -> None:
    """One card per player per day (the rest 'coincide with' it), then at most
    TEAM_CARDS_PER_DAY new cards per team per day."""
    by_day: dict[tuple, list[Event]] = defaultdict(list)
    for e in events:
        by_day[(e.entity_type, e.entity_id, e.first_seen)].append(e)
    for group in by_day.values():
        if len(group) < 2:
            continue
        group.sort(key=lambda e: (-announce_score(e), e.event_id))
        primary = group[0]
        primary.extra["coincides"] = [
            SHORT.get((e.change_type, e.direction), e.change_type) for e in group[1:]
        ]
        primary.extra["coincides_ids"] = [e.event_id for e in group[1:]]
        for e in group[1:]:
            e.merged_into = primary.event_id
    per_team: dict[tuple, list[Event]] = defaultdict(list)
    for e in events:
        if e.merged_into is None:
            per_team[(e.team_id, e.first_seen)].append(e)
    for group in per_team.values():
        group.sort(key=lambda e: (-announce_score(e), e.event_id))
        for e in group[C.TEAM_CARDS_PER_DAY :]:
            e.capped = True


def full_text(e: Event) -> str:
    text = e.extra.get("text", "")
    co = e.extra.get("coincides")
    if co:
        text += f" Coincides with {_and(co)}."
    return text


def shown(events: list[Event]) -> list[Event]:
    return [e for e in events if e.merged_into is None and not e.capped]


def replay_report(events: list[Event], windows_count: Counter) -> None:
    cards = shown(events)
    per_day = Counter(e.first_seen for e in cards)
    days = sorted(per_day)
    counts = np.array([per_day[d] for d in days]) if days else np.array([0])
    print(f"cards: {len(cards)} over {len(days)} game days")
    print(f"per day: median {np.median(counts):.0f}, mean {counts.mean():.1f}, "
          f"10th-90th pct {np.percentile(counts, 10):.0f}-{np.percentile(counts, 90):.0f}, max {counts.max()}")  # fmt: skip
    by_type = Counter((e.change_type, e.direction) for e in cards)
    for k, v in sorted(by_type.items()):
        print(f"  {k[0]:9} {k[1]:10} {v:5}")
    print("windows flagged per metric (target ~5% at the 95th percentile):")
    for metric, (flagged, total) in sorted(windows_count.items()):
        print(f"  {metric:14} {flagged:6} / {total:6} = {100 * flagged / max(total, 1):.1f}%")


def flag_rates(per_entity: list[list[Window]], rarity: Rarity) -> dict:
    out: dict = defaultdict(lambda: [0, 0])
    for ws in per_entity:
        for w in ws:
            for metric, (_, _, s) in w.metrics.items():
                if s is None or (isinstance(s, float) and math.isnan(s)):
                    continue
                out[metric][1] += 1
                if rarity(metric, w, s) >= C.RARITY_CUTOFF:
                    out[metric][0] += 1
    return out


def write(
    conn, events: list[Event], ref: pd.DataFrame, full: dict, abbrevs: dict, as_of: date
) -> None:
    conn.execute("create schema if not exists feed")
    conn.execute("drop table if exists feed.change_events")
    conn.execute(
        """
        create table feed.change_events (
            event_id text primary key, entity_type text not null, entity_id int not null,
            entity_name text not null, team_id int not null, team_abbrev text, season int not null,
            change_type text not null, direction text not null, metric text not null,
            before double precision, after double precision, rarity_pct double precision,
            level int, first_seen date not null, last_seen date not null, ended date,
            state text not null, window_start date, importance double precision,
            score double precision not null, card_text text not null,
            merged_into text, capped boolean not null, detail jsonb
        )
        """
    )
    rows = []
    for e in events:
        age = (as_of - e.first_seen).days
        freshness = 0.5 ** (age / C.FRESHNESS_HALF_LIFE_DAYS)
        name = (
            full.get(e.entity_id, str(e.entity_id))
            if e.entity_type == "player"
            else abbrevs.get(e.entity_id, "")
        )
        detail = {k: v for k, v in e.extra.items() if k in ("coincides", "coincides_ids", "usual_starter",
                                                               "other_starter", "lines_now", "lines_before",
                                                               "series")}  # fmt: skip
        # linemates by name too, so the page and the card don't need another lookup
        for k in ("lines_now", "lines_before"):
            if k in detail:
                detail[k + "_names"] = [full.get(int(p), str(p)) for p in detail[k]]
        rows.append((
            e.event_id, e.entity_type, e.entity_id, name, e.team_id, abbrevs.get(e.team_id),
            e.season, e.change_type, e.direction, e.metric, _num(e.before), _num(e.after),
            e.rarity_pct, e.level, e.first_seen, e.last_seen, e.ended, e.state, e.window_start,
            e.importance, round(announce_score(e) * freshness, 6), full_text(e), e.merged_into,
            e.capped, json.dumps(detail, default=_json),
        ))  # fmt: skip
    with conn.cursor() as cur:
        cur.executemany(
            "insert into feed.change_events values (" + ", ".join(["%s"] * 25) + ")", rows
        )
    conn.execute("drop table if exists feed.swing_reference")
    conn.execute(
        "create table feed.swing_reference (metric text, grp text, band int, n int, "
        "quantiles double precision[], primary key (metric, grp, band))"
    )
    with conn.cursor() as cur:
        cur.executemany(
            "insert into feed.swing_reference values (%s, %s, %s, %s, %s)",
            [(r.metric, r.grp, r.band, r.n, r.quantiles) for r in ref.itertuples()],
        )


def _num(v) -> float | None:
    return float(v) if isinstance(v, (int, float, np.integer, np.floating)) else None


def _json(v):
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, tuple):
        return list(v)
    raise TypeError(type(v))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--write", action="store_true", help="write feed.change_events")
    parser.add_argument("--replay", type=int, help="report card counts for this season")
    args = parser.parse_args()

    with psycopg.connect(WAREHOUSE_URL, row_factory=dict_row) as conn:
        seasons = [r["season"] for r in conn.execute(
            "select distinct season from analytics_marts.dim_games where game_type = 2 order by 1"
        ).fetchall()]  # fmt: skip
        current = seasons[-1]
        target = args.replay or current
        pg, tg, pairs, team_pairs, names, full, abbrevs = load(conn, seasons)

        # the reference: completed seasons (for a replay, the seasons up to and including
        # it, so the replay shows how the cutoffs behave in the data they came from)
        ref_seasons = [s for s in seasons if s < current] or [current]
        ref_windows = []
        for s in ref_seasons:
            ref_windows += [w for ws in all_windows(s, pg, tg, pairs, team_pairs)[0] for w in ws]
        ref = build_reference(ref_windows)
        rarity = Rarity(ref)

        events = detect_season(target, pg, tg, pairs, team_pairs, rarity, names)
        per_entity = all_windows(target, pg, tg, pairs, team_pairs)[0]
        replay_report(events, flag_rates(per_entity, rarity))

        if args.write and not args.replay:
            as_of = max(pg.loc[pg["season"] == current, "game_date"])
            write(conn, events, ref, full, abbrevs, as_of)
            conn.commit()
            print(f"wrote {len(events)} events as of {as_of}")


if __name__ == "__main__":
    main()
