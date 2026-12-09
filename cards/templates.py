"""The share-card layouts. Each card makes one claim, readable in about two seconds:

    top line   who, season, games, as-of date
    headline   one sentence built from the data (also the image's alt text)
    chart      the page's chart, redrawn
    footer     the page's URL and the site name

Two formats: "og" (1200x630, the link preview) and "portrait" (1080x1350, the download).
The top right holds the badge: the player's NHL headshot on a disc of his team's colour
(with a team chip), or the team's abbreviation on that disc; the team colour also washes
in behind it. No team logos (the NHL serves them only as SVG). Rules for every card: no
text under 24px on the 1200x630 canvas, about 25 words at most outside numbers and labels.
"""

import re
from dataclasses import dataclass
from datetime import date

from cards.draw import (
    NAVY_LIGHT,
    NEGATIVE,
    POSITIVE,
    SKY,
    SLATE_300,
    SLATE_400,
    SLATE_500,
    TOTAL,
    WHITE,
    Canvas,
    font,
    ordinal,
    signed,
    team_accent,
    team_glow,
)

SITE = "hockeygdb.com"


@dataclass(frozen=True)
class Format:
    width: int
    height: int
    pad: int
    top: int  # top-line text size
    head: int  # headline size
    head_lines: int
    label: int  # chart labels and values
    foot: int
    badge: int  # the headshot / team disc's radius


FORMATS = {
    "og": Format(1200, 630, pad=56, top=26, head=54, head_lines=2, label=26, foot=24, badge=76),
    "portrait": Format(
        1080, 1350, pad=72, top=34, head=80, head_lines=4, label=34, foot=30, badge=116
    ),
}


def season_label(season: int) -> str:
    return f"{season // 10000}–{season % 100:02d}"


def as_of_label(d: date) -> str:
    return f"as of {d:%b} {d.day}, {d.year}"


def frame(
    fmt: Format,
    abbrev: str,
    top_line: str,
    headline: str,
    footer: str,
    headshot: bytes | None = None,
) -> tuple[Canvas, tuple]:
    """Background in the team's colours, the badge (headshot or team), top line, headline
    and footer. Returns the canvas and the box left for the chart."""
    c = Canvas(fmt.width, fmt.height)
    p = fmt.pad
    accent = team_accent(abbrev)
    # the team's colour washes in from the top right, behind the badge
    radius = fmt.badge
    bx, by = fmt.width - p - radius, p - 8 + radius
    c.glow((bx, by), fmt.width * 0.62, team_glow(abbrev))
    edge = 12 if fmt.width < 1100 or fmt.height < 700 else 14
    c.rect((0, 0, edge, fmt.height), accent)
    c.badge((bx, by), radius, abbrev, headshot)
    badge_bottom = by + radius + round(fmt.label * 0.5)
    full = fmt.width - 2 * p
    beside = full - 2 * radius - round(fmt.label * 1.2)

    top_font = font("body_semi", fmt.top)
    y = p - 8
    # the top line wraps on the narrow portrait (long names, a full record)
    for line in c.wrap(top_line, top_font, beside)[:2]:
        c.text((p, y), line, top_font, SLATE_300)
        y += round(fmt.top * 1.3)
    y += round(fmt.top * 0.4)

    # the headline: lines level with the badge are narrower; a long one steps down in
    # size rather than losing words
    for size in (round(fmt.head * k) for k in (1, 0.9, 0.8, 0.72, 0.65)):
        head_font = font("display", size)
        line_h = round(size * 1.06)
        y_start = y

        def width(i: int, y_start=y_start, line_h=line_h) -> float:
            return beside if y_start + i * line_h < badge_bottom else full

        lines = c.wrap(headline, head_font, width)
        if len(lines) <= fmt.head_lines:
            break
    for line in lines[: fmt.head_lines]:
        c.text((p, y), line, head_font, WHITE)
        y += line_h
    y = max(y, badge_bottom - round(fmt.head * 0.45))

    # footer: the page's URL left, the site name right ("g" in the site's sky blue)
    fy = fmt.height - p + 12
    foot_font = font("body", fmt.foot)
    brand = font("display", round(fmt.foot * 1.35))
    room = fmt.width - 2 * p - c.text_width("HOCKEYGDB", brand) - fmt.foot * 2
    if c.text_width(footer, foot_font) > room and " · " in footer:
        # too long beside the site name: the caption goes on its own line above the URL
        caption, footer = footer.rsplit(" · ", 1)
        c.text((p, fy - round(fmt.foot * 1.4)), caption, foot_font, SLATE_400, anchor="ls")
        fy_chart = fy - round(fmt.foot * 1.4)
    else:
        fy_chart = fy
    c.text((p, fy), footer, foot_font, SLATE_400, anchor="ls")
    x = fmt.width - p
    for part, colour in (("DB", WHITE), ("G", SKY), ("HOCKEY", WHITE)):
        c.text((x, fy), part, brand, colour, anchor="rs")
        x -= c.text_width(part, brand)

    chart = (p, y + round(fmt.head * 0.45), fmt.width - p, fy_chart - round(fmt.foot * 2.2))
    return c, chart


@dataclass
class Row:
    label: str
    value: float
    total: bool = False
    note: str | None = None  # small grey text after the value, e.g. a rank
    sub: str | None = None  # second line under the label, e.g. "412 shots"
    luck: float = 0.0  # part of a step drawn striped (same sign as value)
    digits: int = 1
    explain: str | None = None  # plain-English line under the row, full width (explain=True)
    unit: str = ""  # after a step's value, e.g. " pts"


def nice_step(rough: float) -> float:
    import math

    power = 10 ** math.floor(math.log10(max(rough, 1e-9)))
    unit = rough / power
    return (1 if unit <= 1 else 2 if unit <= 2 else 5 if unit <= 5 else 10) * power


def waterfall(
    c: Canvas, box, rows: list[Row], fmt: Format, *, running=True, marker=None, explain=False
) -> None:
    """Labels left, bars middle, values right, on an axis from 0. A total row's bar runs
    from 0; a step's bar floats from the running total (running=False: every bar stands
    on 0, for parts with no natural order). marker = (label, value) draws a dashed line
    across the rows, labelled above them. explain=True draws each row's explain line in
    small grey text under it, across the full width."""
    x0, y0, x1, y1 = box
    lab_f = font("body_semi", fmt.label)
    val_f = font("body_semi", fmt.label)
    note_f = font("body", fmt.label)
    sub_f = font("body", round(fmt.label * 0.92))
    # the explanation steps down in size until every row keeps room for its label and bar
    for k in (0.7, 0.65, 0.6, 0.56):
        ex_size = round(fmt.label * k)
        ex_f = font("body", ex_size)
        ex_h = round(ex_size * 1.28)
        ex_lines = [c.wrap(r.explain, ex_f, x1 - x0) if explain and r.explain else [] for r in rows]
        spare = y1 - y0 - sum(map(len, ex_lines)) * ex_h - (round(fmt.label * 1.9) if marker else 0)
        if spare / len(rows) >= fmt.label * 1.5:
            break

    label_w = min(max(c.text_width(r.label, lab_f) for r in rows), (x1 - x0) * 0.36)
    value_w = max(
        c.text_width(_value_text(r), val_f) + (c.text_width(f"  {r.note}", note_f) if r.note else 0)
        for r in rows
    )
    gap = round(fmt.label * 0.8)
    bx0, bx1 = x0 + label_w + gap, x1 - value_w - gap

    # running totals and the axis
    running_total = running
    ends, bases, running = [], [], 0.0
    for r in rows:
        if r.total:
            bases.append(None)
            running = r.value
        elif not running_total:
            bases.append(0.0)
        else:
            bases.append(running)
            running += r.value
        ends.append(r.value if r.total or not running_total else running)
    values = [*ends, *(b for b in bases if b is not None)]
    if marker:
        values.append(marker[1])
    lo, hi = min(*values, 0.0), max(*values, 0.0)
    span = (hi - lo) or 1.0

    def x(v: float) -> float:
        return bx0 + (v - lo) / span * (bx1 - bx0)

    marker_space = round(fmt.label * 1.9) if marker else 0
    n_lines = len(rows) + sum(1 for r in rows if r.sub) * 0.75
    row_h = (y1 - y0 - marker_space - sum(map(len, ex_lines)) * ex_h) / n_lines
    bar_h = min(round(row_h * 0.52), round(fmt.label * 1.05))

    if lo < 0 < hi:
        c.d.line((x(0), y0 + marker_space, x(0), y1), fill=SLATE_500, width=2)

    y = y0 + marker_space
    bands = []  # (top, bottom) of each row's bar line: the marker crosses these only
    for r, base, end, lines in zip(rows, bases, ends, ex_lines, strict=True):
        h = row_h * (1.75 if r.sub else 1)
        cy = y + row_h / 2
        c.text(
            (x0, cy), _fit(c, r.label, lab_f, label_w), lab_f, WHITE if r.total else SLATE_300, "lm"
        )
        if r.sub:
            c.text((x0, cy + row_h * 0.62), r.sub, sub_f, SLATE_400, "lm")
        top, bottom = cy - bar_h / 2, cy + bar_h / 2
        radius = round(bar_h / 4)
        if r.total:
            a, b = sorted((x(0), x(r.value)))
            c.rect((a, top, b, bottom), TOTAL, radius)
        else:
            colour = POSITIVE if r.value >= 0 else NEGATIVE
            solid_end = base + r.value - r.luck
            a, b = sorted((x(base), x(solid_end)))
            c.rect((a, top, max(b, a + 3), bottom), colour, radius)
            if abs(r.luck) > 1e-9:
                a, b = sorted((x(solid_end), x(end)))
                c.hatched((a, top, max(b, a + 3), bottom), colour, radius)
        # value, then the note in grey
        vx = x1
        if r.note:
            c.text((vx, cy), r.note, note_f, SLATE_400, "rm")
            vx -= c.text_width(f"  {r.note}", note_f)
        c.text((vx, cy), _value_text(r), val_f, WHITE, "rm")
        bands.append((y, cy + bar_h / 2 + 4))
        # the explanation hangs just under the label
        ey = cy + fmt.label * 0.75
        for line in lines:
            c.text((x0, ey), line, ex_f, SLATE_400, "lt")
            ey += ex_h
        y += h + len(lines) * ex_h

    if marker:
        label, value = marker
        mx = x(value)
        if any(ex_lines):
            # broken at each explanation line, which runs under the bars
            for i, (top, bottom) in enumerate(bands):
                c.dashed_vline(mx, y0 + marker_space - fmt.label * 0.4 if i == 0 else top, bottom)
        else:
            c.dashed_vline(mx, y0 + marker_space - fmt.label * 0.4, y - row_h * 0.1)
        text = f"{label} {value:.1f}"
        tw = c.text_width(text, note_f)
        tx = min(max(mx - tw / 2, bx0), x1 - tw)
        c.text((tx, y0), text, note_f, SLATE_300, "lt")


def _value_text(r: Row) -> str:
    return f"{r.value:.{r.digits}f}" if r.total else signed(r.value, r.digits) + r.unit


def _fit(c: Canvas, s: str, f, width: float) -> str:
    if c.text_width(s, f) <= width:
        return s
    while s and c.text_width(s + "…", f) > width:
        s = s[:-1]
    return s + "…"


# ---------------------------------------------------------------- team goal differential

TEAM_PARTS = [
    ("gd_xg_5v5", "5v5 play", "5v5 play"),
    ("gd_xg_special", "Special teams", "Special teams"),
    ("gd_xg_other", "4v4, 3v3, pulled goalie", "4v4, 3v3 and pulled-goalie play"),
    ("gd_finishing", "Finishing", "Finishing"),
    ("gd_goaltending", "Goaltending", "Goaltending"),
    ("gd_empty_net", "Empty-net goals", "Empty-net goals"),
]


def team_headline(t: dict) -> str:
    key, _, phrase = max(TEAM_PARTS, key=lambda p: abs(t[p[0]]))
    v = t[key]
    verb = "added" if v >= 0 else "cost"
    return f"{phrase} has {verb} {abs(v):.1f} goals, {ordinal(t['ranks'][key])} in the NHL."


def team_card(t: dict, fmt_name: str) -> tuple[bytes, str]:
    """(png, headline)"""
    fmt = FORMATS[fmt_name]
    headline = team_headline(t)
    top = f"{t['abbrev']} · {season_label(t['season'])} · {t['gp']} GP · {as_of_label(t['as_of'])}"
    c, box = frame(fmt, t["abbrev"], top, headline, f"{SITE}/teams/{t['team_id']}")
    rows = [Row(label, t[key], note=ordinal(t["ranks"][key])) for key, label, _ in TEAM_PARTS]
    # own goals and the like, as on the team page: only when they exist
    if abs(t["gd_unexplained"]) >= 0.05:
        rows.append(Row("Other goals", t["gd_unexplained"]))
    rows.append(
        Row(
            "Goal differential",
            t["goal_diff"],
            total=True,
            note=ordinal(t["ranks"]["goal_diff"]),
            digits=0,
        )
    )
    # each part stands on 0: they have mixed signs and no natural order
    waterfall(c, box, rows, fmt, running=False)
    return c.png(), headline


# ---------------------------------------------------------------- goalie

TIER_NAMES = {"low": "low-danger", "med": "medium-danger", "high": "high-danger"}


def goalie_headline(g: dict) -> str:
    head = f"{signed(g['gsax'])} goals saved above expected, {ordinal(g['gsax_rank'])} of {g['n_goalies']} goalies."
    if g["qs_extreme"]:
        return f"{head} Quality start in {g['quality_starts']} of {g['starts']}."
    sign = 1 if g["gsax"] >= 0 else -1
    tier = max(("low", "med", "high"), key=lambda k: sign * g[f"gsax_{k}"])
    what = "it" if g["gsax"] >= 0 else "the shortfall"
    share = g[f"gsax_{tier}"] / g["gsax"] if g["gsax"] else 0
    # "most" only when it is clearly most; exactly half of +13.2 is not
    if share > 0.55:
        return f"{head} Most of {what} on {TIER_NAMES[tier]} shots."
    if share >= 0.45:
        return f"{head} Half of {what} on {TIER_NAMES[tier]} shots."
    return f"{head} The biggest part on {TIER_NAMES[tier]} shots."


def goalie_card(g: dict, fmt_name: str) -> tuple[bytes, str]:
    """(png, headline)"""
    fmt = FORMATS[fmt_name]
    record = f"{g['wins']}-{g['losses']}-{g['ot_losses']}"
    top = (
        f"{g['name']} · {g['abbrev']} · {season_label(g['season'])} · "
        f"{g['gp']} GP, {g['starts']} GS · {record} · {as_of_label(g['as_of'])}"
    )
    headline = goalie_headline(g)
    c, (x0, y0, x1, y1) = frame(
        fmt, g["abbrev"], top, headline, f"{SITE}/players/{g['player_id']}", g.get("headshot")
    )

    rows = [
        Row(name.capitalize().replace("-danger", ""), g[f"gsax_{k}"], sub=f"{g[f'fa_{k}']} shots")
        for k, name in TIER_NAMES.items()
    ] + [Row("GSAx", g["gsax"], total=True)]

    body = font("body_semi", fmt.label)
    if fmt.width > fmt.height:
        # side by side: tiers left, the starts right
        split = x0 + (x1 - x0) * 0.54
        waterfall(c, (x0, y0, split - 30, y1), rows, fmt)
        _goalie_starts(c, (split + 30, y0, x1, y1), g, fmt, body)
    else:
        mid = y0 + (y1 - y0) * 0.5
        waterfall(c, (x0, y0, x1, mid - 30), rows, fmt)
        _goalie_starts(c, (x0, mid + 20, x1, y1), g, fmt, body)
    return c.png(), headline


# three steps a side: within half a goal of expected, within two, beyond two
START_STEPS = ((0.5, 0.4), (2.0, 0.7), (float("inf"), 1.0))


def start_colour(gsax: float) -> tuple[int, int, int]:
    base = POSITIVE if gsax >= 0 else NEGATIVE
    strength = next(s for limit, s in START_STEPS if abs(gsax) < limit)
    return tuple(
        round(b * strength + n * (1 - strength)) for b, n in zip(base, NAVY_LIGHT, strict=True)
    )  # type: ignore[return-value]


def _goalie_starts(c: Canvas, box, g: dict, fmt: Format, body) -> None:
    """One square per start in date order, blue above expected, red below, in three steps
    each (darker = bigger), really bad starts outlined; a legend; then QS / RBS and the
    workload line."""
    x0, y0, x1, y1 = box
    starts = g["start_list"]
    small = font("body", round(fmt.label * 0.92))
    legend = c.wrap(
        "Blue saved more than expected, red allowed more; darker = bigger", small, x1 - x0
    )[:2]
    work = c.wrap(
        f"Faces {g['xga_per60']:.2f} xGA/60, {ordinal(g['xga_rank'])} hardest of {g['n_goalies']}",
        body,
        x1 - x0,
    )
    # the text under the squares, in label heights: gap, legend, gap, QS line, workload
    text_h = 1.6 + 0.5 + 1.2 * len(legend) + 0.4 + 1.5 + 1.3 * len(work)

    cols = max(1, min(len(starts), 14 if fmt.width > fmt.height else 12))
    gap = 6
    size = min(
        (x1 - x0 - gap * (cols - 1)) / cols, fmt.label * (1.3 if fmt.width > fmt.height else 1.9)
    )
    # a full season (60+ starts) must still fit above the text
    n_rows = max(1, (len(starts) + cols - 1) // cols)
    size = max(8, min(size, ((y1 - y0) - fmt.label * text_h) / n_rows - gap))
    c.text((x0, y0), "Start by start, first to latest", font("body_semi", fmt.label), WHITE, "lt")
    sy = y0 + fmt.label * 1.6
    for i, (gsax, bad) in enumerate(starts):
        r, col = divmod(i, cols)
        bx = x0 + col * (size + gap)
        by = sy + r * (size + gap)
        c.rect((bx, by, bx + size, by + size), start_colour(gsax), 4)
        if bad:
            c.d.rounded_rectangle((bx, by, bx + size, by + size), radius=4, outline=WHITE, width=3)
    ty = sy + n_rows * (size + gap) + fmt.label * 0.5
    for line in legend:
        c.text((x0, ty), line, small, SLATE_400, "lt")
        ty += fmt.label * 1.2
    ty += fmt.label * 0.4
    c.text(
        (x0, ty),
        f"QS {g['quality_starts']}/{g['starts']} · RBS {g['really_bad_starts']}",
        body,
        SLATE_300,
        "lt",
    )
    ty += fmt.label * 1.5
    for line in work:
        c.text((x0, ty), line, body, SLATE_300, "lt")
        ty += fmt.label * 1.3


# ---------------------------------------------------------------- player scoring breakdown


# Same words as web/src/scoringBreakdown.ts. Each row: (explain line, headline ending), with
# {more} / {many} following the bar's sign ("more"/"less", "more"/"fewer") and {lead}
# saying what the bar is relative to ("1.2 more points than usual", "0.4 fewer points than
# an average forward").
WORDS = {
    "Ice time": (
        "{lead}, from playing {many} minutes. Power-play minutes count the most.",
        "playing {more}",
    ),
    "Chance creation": (
        "{lead}, from his team getting {many} chances while he’s on the ice.",
        "his team getting {many} chances with him on the ice",
    ),
    "Finishing: his shots": (
        "{lead}, from his own shots going in {more} often than expected.",
        "his own shooting",
    ),
    "Finishing: teammates": (
        "{lead}, from linemates’ shots going in {more} often than expected while he’s on the ice.",
        "his linemates’ shooting",
    ),
    "Finishing": (
        (
            "{lead}, from shots going in {more} often than expected while he’s on the ice, "
            "his and his linemates’."
        ),
        "shots going in {more} often with him on the ice",
    ),
    "Involvement (IPP)": (
        "{lead}, from being in on {many} of the goals scored while he’s on the ice.",
        "being in on {many} of the goals scored while he’s on the ice",
    ),
    "Empty-net points": ("{lead}, on empty-net goals.", "empty-net points"),
}


def _words(b: dict, r: Row, which: int) -> str:
    noun = "forward" if b["position_group"] == "F" else "defenceman"
    than = (
        "than usual" if b["baseline_type"] == "normal" else f"than an average {noun} at his minutes"
    )
    n = _fmt(r.value)
    many = "more" if r.value >= 0 else "fewer"
    return WORDS[r.label][which].format(
        more="more" if r.value >= 0 else "less",
        many=many,
        lead=f"{n} {many} {'point' if n == '1' else 'points'} {than}",
    )


def player_rows(b: dict, baseline_label: str) -> list[Row]:
    pts = " pts"
    if b["finish_split"]:
        finishing = [
            Row(
                "Finishing: his shots", b["contrib_finish_own"], luck=b["luck_finish_own"], unit=pts
            ),
            Row(
                "Finishing: teammates",
                b["contrib_finish_tm"],
                luck=b["contrib_finish_tm"],
                unit=pts,
            ),
        ]
    else:
        finishing = [Row("Finishing", b["contrib_finishing"], luck=b["luck_finish_own"], unit=pts)]
    noun = "forward" if b["position_group"] == "F" else "defenceman"
    minutes = round(b["toi_per_gp_now"] * 60)
    baseline_explain = (
        f"What he’d have at his usual scoring rate over these {b['gp']} games."
        if b["baseline_type"] == "normal"
        else f"What a typical {noun} would score in his {minutes // 60}:{minutes % 60:02d} a game "
        f"over {b['gp']} games."
    )
    rows = [
        Row(baseline_label, b["baseline_points"] + b["baseline_en_points"], total=True,
            explain=baseline_explain),
        # against the position average the baseline plays his minutes: no ice-time bar
        *([Row("Ice time", b["contrib_toi"], unit=pts)] if b["baseline_type"] == "normal" else []),
        Row("Chance creation", b["contrib_chances"], unit=pts),
        *finishing,
        Row("Involvement (IPP)", b["contrib_ipp"], luck=b["luck_ipp"], unit=pts),
    ]  # fmt: skip
    if abs(b["contrib_en"]) >= 0.05:
        rows.append(Row("Empty-net points", b["contrib_en"], unit=pts))
    for r in rows[1:]:
        r.explain = _words(b, r, 0)
    # partial coverage (games without NHL shift data) is stated where the number is
    actual = "Actual points" if b["gp"] == b["gp_all"] else f"Actual points ({b['gp']} GP)"
    rows.append(
        Row(actual, b["actual_points"] + b["en_points"], total=True, digits=0,
            explain=f"His points in these {b['gp']} games.")
    )  # fmt: skip
    return rows


def _fmt(n: float) -> str:
    return f"{abs(n):.1f}".removesuffix(".0")


def player_headline(b: dict, rows: list[Row]) -> str:
    """Same sentence as the player page: "10.1 points above his usual pace, mostly from
    being in on more of the goals scored while he’s on the ice." The biggest bar is named
    in words, never by its label."""
    delta = rows[-1].value - rows[0].value
    pace = (
        "his usual pace"
        if b["baseline_type"] == "normal"
        else f"an average {'forward' if b['position_group'] == 'F' else 'defenceman'} at his minutes"
    )
    games = f"In {b['gp']} of {b['gp_all']} games: " if b["gp"] < b["gp_all"] else ""
    if abs(delta) < 0.5:
        return f"{games}Right on {pace}."
    direction = "above" if delta > 0 else "below"
    same_way = [r for r in rows[1:-1] if (r.value > 0) == (delta > 0) and r.value != 0]
    head = f"{games}{_fmt(delta)} points {direction} {pace}"
    if not same_way:
        return f"{head}."
    top = max(same_way, key=lambda r: abs(r.value))
    return f"{head}, mostly from {_words(b, top, 1)}."


def prior_span(season: int) -> str:
    start = season // 10000
    return f"{start - 2}–{str(start)[2:]}"


def player_card(p: dict, fmt_name: str) -> tuple[bytes, str]:
    """(png, headline)"""
    fmt = FORMATS[fmt_name]
    b = p["breakdown"]
    if b["baseline_type"] == "normal":
        start_label, caption = (
            f"His {prior_span(p['season'])} pace",
            f"vs his {prior_span(p['season'])} normal",
        )
    else:
        noun = "forward" if b["position_group"] == "F" else "defenceman"
        start_label, caption = (
            # short enough for the label column: its line and the caption say "his minutes"
            f"Average {noun}",
            f"vs an average {noun} at his minutes",
        )
    rows = player_rows(b, start_label)
    headline = player_headline(b, rows)
    games = f"{b['gp']} GP" if b["gp"] == b["gp_all"] else f"{b['gp']} of {b['gp_all']} GP"
    top = (
        f"{p['name']} · {p['abbrev']} · {p['position']} · {season_label(p['season'])} · "
        f"{games} · {as_of_label(p['as_of'])}"
    )
    footer = f"{caption} · {SITE}/players/{p['player_id']}"
    c, box = frame(fmt, p["abbrev"], top, headline, footer, p.get("headshot"))
    sustainable = b["sustainable_points"] + b["en_points"]
    # the explanation lines fit the tall download only
    waterfall(
        c, box, rows, fmt, marker=("Sustainable", sustainable), explain=fmt_name == "portrait"
    )
    return c.png(), headline


# ---------------------------------------------------------------- What Changed event

# the tag on the card (same words as web/src/changes.ts)
EVENT_TAGS = {
    ("role", "up"): "More ice time", ("role", "down"): "Less ice time",
    ("role", "pp_up"): "Bigger PP role", ("role", "pp_down"): "Smaller PP role",
    ("lines", "new"): "New line", ("play", "better"): "Playing better",
    ("play", "worse"): "Playing worse", ("finishing", "hot"): "Hot finishing",
    ("finishing", "cold"): "Cold finishing", ("streak", "hot"): "Point streak",
    ("streak", "cold"): "Scoring drought", ("goalie", "gsax_up"): "Goalies hot",
    ("goalie", "gsax_down"): "Goalies cold", ("goalie", "share_down"): "Starter change",
    ("goalie", "share_up"): "Starter back", ("absence", "out"): "Out of lineup",
}  # fmt: skip

EVENT_UNITS = {
    "toi5": "5v5 ice time a game",
    "pp_share": "share of his team’s PP time",
    "xgf_pct": "5v5 expected-goal share",
    "xgf60": "5v5 expected goals for / 60",
    "xga60": "5v5 expected goals against / 60",
    "starter_share": "share of starts",
    "points": "straight games with a point",
    "games_missed": "straight games missed",
    "gsax10": "goals saved above expected, last 10",
}
# changes measured against past swings; lines, streaks and absences are plain events
RATED = {"role", "play", "finishing", "goalie"}
# metrics whose `before` is a level the sparkline can be compared with
LEVEL_METRICS = {"toi5", "pp_share", "xgf_pct", "xgf60", "xga60", "starter_share"}


def metric_value(metric: str, v: float) -> str:
    if metric == "toi5":
        s = round(v)
        return f"{s // 60}:{s % 60:02d}"
    if metric in ("pp_share", "xgf_pct", "starter_share"):
        return f"{v * 100:.0f}%"
    if metric in ("xgf60", "xga60"):
        return f"{v:.2f}"
    if metric in ("finishing", "gsax10"):
        return signed(v)
    return str(round(v))


def event_figures(e: dict) -> tuple[str | None, str, str] | None:
    """(before or None, after, what it measures), as on the site's card."""
    m = e["metric"]
    if m in LEVEL_METRICS and e["before"] is not None and e["after"] is not None:
        return metric_value(m, e["before"]), metric_value(m, e["after"]), EVENT_UNITS[m]
    if m == "finishing" and e["before"] is not None:
        return None, f"{e['after']:.0f} G", f"on {e['before']:.1f} expected, last 10 games"
    if m in ("gsax10", "points", "games_missed") and e["after"] is not None:
        return None, metric_value(m, e["after"]), EVENT_UNITS[m]
    return None


def event_headline(e: dict) -> str:
    """The card's first sentence: the claim. (The site shows the whole card text.)"""
    # a sentence ends at ". " after a lowercase letter, digit or %: not after an initial
    first = re.split(r"(?<=[a-z0-9%])\. (?=[A-Z])", e["card_text"])[0]
    return first if first.endswith(".") else f"{first}."


def short_day(d: date) -> str:
    return f"{d:%b} {d.day}"


def event_card(e: dict, fmt_name: str) -> tuple[bytes, str]:
    """(png, headline): tag, who; the claim; before -> after; the trailing-10 line with the
    10 games shaded; how rare the swing is."""
    fmt = FORMATS[fmt_name]
    tag = EVENT_TAGS.get((e["change_type"], e["direction"]), e["change_type"]).upper()
    who = f"{e['entity_name']} · " if e["entity_type"] == "player" else ""
    top = f"{tag} · {who}{e['team_abbrev']} · {season_label(e['season'])}"
    headline = event_headline(e)
    # the 10-game window, for changes measured over one (a streak counts its own games)
    span = (
        f"Games {short_day(e['window_start'])} – {short_day(e['first_seen'])}"
        if e["window_start"] and e["change_type"] in RATED
        else short_day(e["first_seen"])
    )
    footer = f"{span} · {SITE}/events/{e['event_id']}"
    c, (x0, y0, x1, y1) = frame(
        fmt, e["team_abbrev"] or "", top, headline, footer, e.get("headshot")
    )

    label_f = font("body", fmt.label)
    rare = e["rarity_pct"] is not None and e["change_type"] in RATED
    rarity = f"Rarer than {min(int(e['rarity_pct']), 99)}% of 10-game swings" if rare else None
    if rarity:
        c.text((x0, y1), rarity, label_f, SLATE_400, "ls")
        y1 -= round(fmt.label * 1.8)

    series = e["detail"].get("series") or []
    landscape = fmt.width > fmt.height
    if e["change_type"] == "lines":
        _event_lines(c, (x0, y0, x1, y1), e, fmt)
        return c.png(), headline

    figures = event_figures(e)
    if len(series) >= 3:
        if landscape:
            split = x0 + (x1 - x0) * 0.42
            _event_figures(c, (x0, y0, split - 24, y1), figures, fmt)
            _sparkline(c, (split + 24, y0, x1, y1), e, series, fmt)
        else:
            mid = y0 + (y1 - y0) * 0.36
            _event_figures(c, (x0, y0, x1, mid), figures, fmt)
            _sparkline(c, (x0, mid + 30, x1, y1), e, series, fmt)
    else:
        _event_figures(c, (x0, y0, x1, y1), figures, fmt)
    return c.png(), headline


def _event_figures(c: Canvas, box, figures, fmt: Format) -> None:
    if figures is None:
        return
    x0, y0, x1, y1 = box
    before, after, unit = figures
    big = font("display", round(fmt.head * 1.7))
    small = font("display", round(fmt.head * 1.05))
    unit_f = font("body", fmt.label)
    # centre the figure and its label in the box's height
    block = fmt.head * 1.7 + fmt.label * 1.6
    by = y0 + max(0, (y1 - y0 - block) / 2) + fmt.head * 1.4
    x = x0
    if before is not None:
        c.text((x, by), before, small, SLATE_400, "ls")
        x += c.text_width(before, small) + fmt.label * 0.6
        # an arrow drawn as lines: the display font has no arrow glyph
        w, ay = fmt.head * 0.75, by - fmt.head * 0.42
        c.d.line((x, ay, x + w, ay), fill=SLATE_400, width=5)
        c.d.polygon([(x + w + 4, ay), (x + w - 14, ay - 12), (x + w - 14, ay + 12)], fill=SLATE_400)
        x += w + fmt.label * 0.8
    c.text((x, by), after, big, WHITE, "ls")
    for i, line in enumerate(c.wrap(unit, unit_f, x1 - x0)[:2]):
        c.text((x0, by + fmt.label * (0.5 + 1.25 * i)), line, unit_f, SLATE_300, "lt")


def _sparkline(c: Canvas, box, e: dict, series: list, fmt: Format) -> None:
    """The trailing-10-game value, game by game; the card's 10 games shaded and the level
    before them dashed."""
    x0, y0, x1, y1 = box
    days = [date.fromisoformat(d).toordinal() for d, _ in series]
    values = [v for _, v in series]
    # the dashed line: where he was before, or "as expected" for goals above expected
    if e["metric"] in LEVEL_METRICS:
        before, before_label = e["before"], f"before {metric_value(e['metric'], e['before'])}"
    elif e["metric"] in ("finishing", "gsax10"):
        before, before_label = 0.0, "as expected"
    else:
        before, before_label = None, ""
    levels = values + ([before] if before is not None else [])
    lo, hi = min(levels), max(levels)
    pad = (hi - lo) * 0.12 or 1.0
    lo, hi = lo - pad, hi + pad
    d0, d1 = days[0], max(days[-1], days[0] + 1)

    def px(d: int) -> float:
        return x0 + (d - d0) / (d1 - d0) * (x1 - x0)

    def py(v: float) -> float:
        return y1 - (v - lo) / (hi - lo) * (y1 - y0)

    if e["window_start"]:
        a = max(x0, px(e["window_start"].toordinal()))
        c.rect((a, y0, px(e["first_seen"].toordinal()), y1), NAVY_LIGHT, 6)
    c.d.line((x0, y1, x1, y1), fill=SLATE_500, width=2)
    if before is not None:
        yb = py(before)
        x = x0
        while x < x1:
            c.d.line((x, yb, min(x + 12, x1), yb), fill=SLATE_400, width=3)
            x += 22
        note_f = font("body", fmt.label)
        c.text((x0 + 6, yb - 8), before_label, note_f, SLATE_400, "lb")
    points = [(px(d), py(v)) for d, v in zip(days, values, strict=True)]
    c.d.line(points, fill=SKY, width=6, joint="curve")
    lx, ly = points[-1]
    c.d.ellipse((lx - 9, ly - 9, lx + 9, ly + 9), fill=SKY, outline=WHITE, width=3)


def _event_lines(c: Canvas, box, e: dict, fmt: Format) -> None:
    """A new top line: now vs before, the forwards who came in marked."""
    x0, y0, x1, y1 = box
    d = e["detail"]
    head_f = font("body_semi", fmt.label)
    name_f = font("display", round(fmt.head * 0.8))
    groups = [("NOW", d.get("lines_now_names") or [], d.get("lines_now") or [], d.get("lines_before") or []),
              ("BEFORE", d.get("lines_before_names") or [], d.get("lines_before") or [], d.get("lines_now") or [])]  # fmt: skip
    landscape = fmt.width > fmt.height
    col_w = (x1 - x0) / 2 if landscape else x1 - x0
    for i, (title, names, ids, other) in enumerate(groups):
        gx = x0 + (col_w * i if landscape else 0)
        gy = y0 + (0 if landscape else i * (y1 - y0) / 2)
        c.text((gx, gy), title, head_f, SLATE_400, "lt")
        ny = gy + fmt.label * 1.5
        for name, pid in zip(names, ids, strict=False):
            colour = SKY if pid not in other else WHITE
            c.text((gx, ny), _fit(c, name, name_f, col_w - 20), name_f, colour, "lt")
            ny += fmt.head * 0.95
