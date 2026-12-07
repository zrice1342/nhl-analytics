"""Shrinkage constants for the scoring breakdown's noisy factors.

Three ratios move a lot on luck: his own finishing (goals / ixG), his teammates' finishing
while he's on the ice ((GF - G) / (xGF - ixG)), and his involvement (IPP = points / GF).
A season's raw value overstates how far from average a player really is, so the breakdown
uses shrunk values instead:

    shrunk = (numerator + k * mean) / (denominator + k)

i.e. the player's own record plus k "average" units of denominator. k comes from
split-half reliability: each player-season's games are split odd vs even; if the two
halves correlate r across players, a half with denominator n is n / (n + k) signal, so
k = n * (1 - r) / r. Big k = mostly luck (teammate finishing), small k = a real skill.

Fitted per factor and position group (F / D), states pooled, on completed regular seasons,
then written to dbt/seeds/scoring_shrinkage.csv, which the breakdown model reads. Rerun
each offseason (or when a season is added):

    uv run python -m ml.breakdown.fit_shrinkage
"""

import os
from pathlib import Path

import numpy as np
import pandas as pd
import psycopg

WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@127.0.0.1:5433/warehouse")
SEED = Path(__file__).resolve().parents[2] / "dbt" / "seeds" / "scoring_shrinkage.csv"

# completed regular seasons only; the current one is what the constants get applied to
SEASONS = (20242025, 20252026)
# a player-season half needs this much denominator to enter the correlation
MIN_HALF_DENOMINATOR = {"finish_own": 2.0, "finish_tm": 3.0, "ipp": 4.0}
# reliability is floored here: a factor with no measurable signal still gets a finite k
# (k = n * 19, i.e. ~5% signal at the average half), never a division by zero
MIN_RELIABILITY = 0.05

QUERY = """
    select
        player_id,
        season,
        is_forward,
        state,
        game_date,
        game_id,
        g,
        points,
        ixg,
        onice_gf,
        onice_xgf
    from analytics_marts.fct_skater_game_state
    where game_type = 2
      and has_shift_data
      and season = any(%s)
"""


def factor_parts(df: pd.DataFrame) -> dict[str, tuple[pd.Series, pd.Series]]:
    """(numerator, denominator) of each ratio, row by row."""
    return {
        "finish_own": (df["g"], df["ixg"]),
        "finish_tm": (df["onice_gf"] - df["g"], df["onice_xgf"] - df["ixg"]),
        "ipp": (df["points"], df["onice_gf"]),
    }


def fit(df: pd.DataFrame) -> pd.DataFrame:
    # odd vs even games within each player-season, in date order (a game's states share
    # its half)
    games = df[["player_id", "season", "game_date", "game_id"]].drop_duplicates()
    games = games.sort_values(["player_id", "season", "game_date", "game_id"])
    games["half"] = games.groupby(["player_id", "season"]).cumcount() % 2
    df = df.merge(games[["player_id", "season", "game_id", "half"]])

    rows = []
    for factor, (num, den) in factor_parts(df).items():
        parts = df[["player_id", "season", "is_forward", "state", "half"]].assign(num=num, den=den)
        for is_forward, grp in parts.groupby("is_forward"):
            # k is fitted with the states pooled: per state, most cells have too few
            # players to correlate. The mean each player is shrunk toward stays per state
            # (a forward's IPP is ~0.65 at 5v5 and ~0.58 on the power play).
            halves = grp.groupby(["player_id", "season", "half"])[["num", "den"]].sum()
            wide = halves.unstack("half").dropna()
            floor = MIN_HALF_DENOMINATOR[factor]
            wide = wide[(wide[("den", 0)] >= floor) & (wide[("den", 1)] >= floor)]
            a = wide[("num", 0)] / wide[("den", 0)]
            b = wide[("num", 1)] / wide[("den", 1)]
            r = float(np.corrcoef(a, b)[0, 1])
            reliability = max(r, MIN_RELIABILITY)
            n_half = float((wide[("den", 0)] + wide[("den", 1)]).mean() / 2)
            k = n_half * (1 - reliability) / reliability
            for state, s in grp.groupby("state"):
                rows.append(
                    {
                        "factor": factor,
                        "state": state,
                        "position_group": "F" if is_forward else "D",
                        # a ratio of sums: big samples count more
                        "mean": round(s["num"].sum() / s["den"].sum(), 6),
                        "k": round(k, 4),
                        "split_half_r": round(r, 4),
                        "n_player_seasons": len(wide),
                        "mean_half_denominator": round(n_half, 3),
                    }
                )
    return pd.DataFrame(rows).sort_values(["factor", "state", "position_group"])


def main() -> None:
    with psycopg.connect(WAREHOUSE_URL) as conn:
        cur = conn.execute(QUERY, (list(SEASONS),))
        df = pd.DataFrame(cur.fetchall(), columns=[c.name for c in cur.description])
    out = fit(df)
    SEED.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(SEED, index=False, lineterminator="\n")
    print(out.to_string(index=False))
    print(f"\nwrote {SEED}")


if __name__ == "__main__":
    main()
