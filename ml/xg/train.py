"""Expected-goals model: P(goal) for every unblocked, non-empty-net shot.

Trained on completed seasons only; the current season is scored by that model, never
trained on. So:
  - the current season is an honest out-of-sample test, printed on every run;
  - xG is settled: the training data only changes when a season ends, and the model is
    trained the same way every time (fixed seed, no random early-stopping split), so
    nightly reruns produce identical numbers and a shot's xG doesn't move as more games
    are played;
  - when a new season's games first appear, the previous one joins the training set and
    every season is rescored once.

The model is gradient-boosted trees (scikit-learn's HistGradientBoostingClassifier). It
replaced a logistic regression (lr-v4) whose straight-line distance and angle effects were
too flat: on 2026-27 it under-predicted 5-20% shots by ~8% and over-predicted 20%+ shots
by ~10-18%. The trees fit those curves and the shot type x distance interplay themselves:
out-of-sample AUC 0.758 -> 0.764, log loss 0.2288 -> 0.2257, every xG band within ~10%.

Strength goes in as the skater counts on each side (5v5, 4v4 and 3v3 are different
games: 3v3 overtime scores far more often) plus the state (pp, sh, extra attacker).

gbm-v6 adds what happened just before the shot (fct_shots): seconds since the previous
event and its type, how far and how fast the play moved to the shot, east-west movement,
where the previous event was, the angle swing on rebounds, and the score. AUC 0.764 ->
0.779, log loss 0.2257 -> 0.2211. Home/away was tested and left out: it added nothing.
Elite shooters still beat their xG by ~12% (top 30 by earlier goals, out of sample) with
or without these: that's finishing skill, which a shot model shouldn't remove.

No per-arena adjustment for scorer bias: comparing shots at each arena with the same teams'
road games (5v5, 2024-25 to 2026-27), arenas differ by about +-3% in xG per shot beyond
noise, but goals follow those gaps (about two-thirds of each is real once noise is allowed
for), leaving ~1% that could be scorer placement. Too small to correct without adding noise.

Each completed season is then calibrated per game type and strength partition (5v5, PP,
PK, other): its xG is scaled so that partition's xG = its goals. Scoring rates move a few
percent between seasons (2024-25 ran 2.4% above the pooled model), and without this every
goalie that season would look worse by the same amount. So GSAx and goals above xG mean
"vs an average player that season, in that situation". The current season stays raw model
output until it ends: calibrating it would move its xG every night.

    uv run python -m ml.xg.train           # train and evaluate
    uv run python -m ml.xg.train --write   # ...and overwrite ml.shot_xg
"""

import argparse
import os

import numpy as np
import pandas as pd
import psycopg
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import log_loss, roc_auc_score

# trains on and writes to the warehouse; Neon only gets the finished tables (ingest/publish.py)
WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@127.0.0.1:5433/warehouse")
MODEL = "gbm-v6"


TRAINING_QUERY = """
    select
        game_id,
        event_id,
        season,
        game_date,
        game_type,
        is_goal,
        shot_distance_ft,
        shot_angle_deg,
        shot_type,
        strength_state,
        strength_label,
        shooter_skaters,
        defender_skaters,
        rebound_type,
        score_diff,
        seconds_since_prev_event,
        prev_event_type,
        prev_event_distance_ft,
        distance_from_prev_ft,
        speed_from_prev_ft_s,
        lateral_movement_ft,
        rebound_angle_change_deg,
        prev_x_norm,
        prev_y_norm
    from analytics_marts.fct_shots
    where is_fenwick
      and strength_state <> 'empty_net'
    -- the trees depend on row order, and Postgres returns rows in no fixed order: sorted,
    -- the same data always trains the same model
    order by game_id, event_id
"""


def load_shots() -> pd.DataFrame:
    with psycopg.connect(WAREHOUSE_URL) as conn:
        cur = conn.execute(TRAINING_QUERY)
        rows = cur.fetchall()
        columns = [c.name for c in cur.description]
    return pd.DataFrame(rows, columns=columns)


NUMERIC_FEATURES = [
    "shot_distance_ft",
    "shot_angle_deg",
    "shooter_skaters",
    "defender_skaters",
    "score_diff",
    # pre-shot movement; missing (no earlier event in the period) is left to the trees
    "seconds_since_prev_event",
    "prev_event_distance_ft",
    "distance_from_prev_ft",
    "speed_from_prev_ft_s",
    "lateral_movement_ft",
    "rebound_angle_change_deg",
    "prev_x_norm",
    "prev_y_norm",
]
CATEGORICAL_FEATURES = ["shot_type", "strength_state", "rebound_type", "prev_event_type"]
# every level the model knows, fixed so the category codes never depend on the data's order
LEVELS = {
    "shot_type": [
        "backhand", "bat", "between-legs", "cradle", "deflected", "poke", "slap", "snap",
        "tip-in", "wrap-around", "wrist",
    ],
    "strength_state": ["even", "extra_attacker", "pp", "sh"],
    "rebound_type": ["none", "quick", "rebound", "second_chance"],
    "prev_event_type": [
        "blocked-shot", "delayed-penalty", "faceoff", "giveaway", "goal", "hit", "missed-shot",
        "penalty", "shot-on-goal", "stoppage", "takeaway",
    ],
}  # fmt: skip


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    X = df[NUMERIC_FEATURES].astype(float)
    # beyond 3 goals the game state is the same (and the rows are few)
    X["score_diff"] = X["score_diff"].clip(-3, 3)
    for col in CATEGORICAL_FEATURES:
        values = df[col]
        if col == "shot_type":
            # shotType is only ever missing on goals, so a separate "unknown"
            # category would leak the target. Impute the most common type.
            values = values.fillna("wrist")
        # a level the NHL adds later becomes missing, which the trees handle
        X[col] = pd.Categorical(values, categories=LEVELS[col])
    return X


def partition(df: pd.DataFrame) -> np.ndarray:
    """The strength partitions calibration and the checks are done in."""
    return np.select(
        [
            (df["strength_state"] == "even") & (df["strength_label"] == "5v5"),
            df["strength_state"] == "pp",
            df["strength_state"] == "sh",
        ],
        ["5v5", "pp", "pk"],
        default="other",  # 4v4, 3v3, extra attacker
    )


def train_model(X_train: pd.DataFrame, y_train: pd.Series):
    model = HistGradientBoostingClassifier(
        learning_rate=0.05,
        max_iter=300,
        max_leaf_nodes=15,
        min_samples_leaf=200,
        l2_regularization=1.0,
        categorical_features="from_dtype",
        # early stopping holds out a random validation split: off, so training is repeatable
        early_stopping=False,
        random_state=0,
    )
    model.fit(X_train, y_train)
    return model


BANDS = [0, 0.02, 0.05, 0.10, 0.20, 0.35, 1]


def evaluate(df: pd.DataFrame, y_test: pd.Series, xg_test, train_rate: float) -> None:
    """Out-of-sample quality on the current season, against 'every shot = league rate'."""
    baseline = [train_rate] * len(y_test)
    print(
        f"log loss  model {log_loss(y_test, xg_test):.4f}  baseline {log_loss(y_test, baseline):.4f}"
    )
    print(f"ROC AUC   {roc_auc_score(y_test, xg_test):.3f}")

    t = pd.DataFrame({"xg": xg_test, "goals": y_test.to_numpy(), "part": partition(df)})
    # calibration: within each xG band, do that many shots actually go in?
    bands = t.groupby(pd.cut(t["xg"], BANDS), observed=True).agg(
        shots=("goals", "size"), xg=("xg", "sum"), goals=("goals", "sum")
    )
    bands["goals_per_xg"] = bands["goals"] / bands["xg"]
    print(bands.round(3))
    parts = t.groupby("part").agg(shots=("goals", "size"), xg=("xg", "sum"), goals=("goals", "sum"))
    parts["goals_per_xg"] = parts["goals"] / parts["xg"]
    print(parts.round(3))


def by_season(df: pd.DataFrame, xg) -> None:
    """Goals per xG for every season and game type: 1.00 = the model's scoring rate is right.
    Completed seasons are in-sample; a drift in the current one would show up here."""
    table = (
        df.assign(xg=xg)
        .groupby(["season", "game_type"])
        .agg(shots=("is_goal", "size"), goals=("is_goal", "sum"), xg=("xg", "sum"))
    )
    table["goals_per_xg"] = table["goals"] / table["xg"]
    print(table.round(3))


# a partition with fewer goals than this in a season and game type (PK or 4v4/3v3 in the
# playoffs) is too noisy to scale on its own; it takes its season and game type's factor
MIN_GOALS = 30


def calibrate(df: pd.DataFrame, xg, completed: pd.Series):
    """Scale each completed (season, game type, strength partition) so its xG sums to its
    goals."""
    out = xg.copy()
    goals = df["is_goal"].to_numpy()
    part = partition(df)
    for (season, game_type), idx in df[completed].groupby(["season", "game_type"]).groups.items():
        rows = df.index.get_indexer(idx)
        overall = goals[rows].sum() / xg[rows].sum()
        factors = {}
        for p in np.unique(part[rows]):
            sub = rows[part[rows] == p]
            n_goals = goals[sub].sum()
            factors[p] = n_goals / xg[sub].sum() if n_goals >= MIN_GOALS else overall
            out[sub] = xg[sub] * factors[p]
        shown = "  ".join(f"{p} x{f:.3f}" for p, f in sorted(factors.items()))
        print(f"calibrate {season} type {game_type}: {shown}")
    # a probability: the largest raw xG is ~0.6, so this never binds in practice
    return out.clip(max=0.99)


def write_predictions(df: pd.DataFrame, xg, version: str) -> None:
    rows = zip(df["game_id"].tolist(), df["event_id"].tolist(), xg.tolist())

    with psycopg.connect(WAREHOUSE_URL, autocommit=True) as conn, conn.transaction():
        conn.execute("truncate ml.shot_xg")
        with conn.cursor().copy(
            "copy ml.shot_xg (game_id, event_id, xg, model_version) from stdin"
        ) as copy:
            for game_id, event_id, p in rows:
                copy.write_row((game_id, event_id, p, version))

    print(f"wrote {len(df):,} predictions to ml.shot_xg ({version})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train and evaluate the xG model.")
    parser.add_argument("--write", action="store_true", help="overwrite ml.shot_xg")
    args = parser.parse_args()

    df = load_shots()
    X = build_features(df)
    y = df["is_goal"].astype(int)

    # the newest season is the one in progress; everything before it is complete
    current = df["season"].max()
    is_train = df["season"] < current
    if not is_train.any():
        raise SystemExit("need at least one completed season to train on")
    trained_on = sorted(int(s) for s in df.loc[is_train, "season"].unique())
    version = f"{MODEL}-thru-{trained_on[-1]}"  # e.g. gbm-v6-thru-20252026
    print(f"train on {trained_on} ({is_train.sum():,} shots), score {current} out of sample")

    model = train_model(X[is_train], y[is_train])
    xg = model.predict_proba(X)[:, 1]

    # quality and drift are judged on the raw model; only what gets written is calibrated
    test = ~is_train.to_numpy()
    evaluate(df[test], y[test], xg[test], train_rate=y[is_train].mean())
    by_season(df, xg)
    xg = calibrate(df, xg, is_train)
    if args.write:
        write_predictions(df, xg, version)
