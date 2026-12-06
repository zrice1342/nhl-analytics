"""Expected-goals model: P(goal) for every unblocked, non-empty-net shot.

Trained on completed seasons only; the current season is scored by that model, never
trained on. So:
  - the current season is an honest out-of-sample test, printed on every run;
  - xG is settled: the training data only changes when a season ends, and logistic
    regression gives the same coefficients on the same data, so nightly reruns produce
    identical numbers and a shot's xG doesn't move as more games are played;
  - when a new season's games first appear, the previous one joins the training set and
    every season is rescored once.

Each completed season (and game type) is then calibrated: its xG is scaled so league xG =
league goals. Scoring rates move a few percent between seasons (2024-25 ran 2.4% above the
pooled model), and without this every goalie that season would look worse by the same
amount. So GSAx and goals above xG mean "vs an average player that season". The current
season stays raw model output until it ends: calibrating it would move its xG every night.

    uv run python -m ml.xg.train           # train and evaluate
    uv run python -m ml.xg.train --write   # ...and overwrite ml.shot_xg
"""

import argparse
import os

import pandas as pd
import psycopg
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# trains on and writes to the warehouse; Neon only gets the finished tables (ingest/publish.py)
WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@127.0.0.1:5433/warehouse")
MODEL = "lr-v4"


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
        rebound_type
    from analytics_marts.fct_shots
    where is_fenwick
      and strength_state <> 'empty_net'
"""


def load_shots() -> pd.DataFrame:
    with psycopg.connect(WAREHOUSE_URL) as conn:
        cur = conn.execute(TRAINING_QUERY)
        rows = cur.fetchall()
        columns = [c.name for c in cur.description]
    return pd.DataFrame(rows, columns=columns)


NUMERIC_FEATURES = ["shot_distance_ft", "shot_angle_deg"]
CATEGORICAL_FEATURES = ["shot_type", "strength_state", "rebound_type"]


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES].copy()
    # shotType is only ever missing on goals, so a separate "unknown"
    # category would leak the target. Impute the most common type.
    X["shot_type"] = X["shot_type"].fillna("wrist")
    return pd.get_dummies(X, columns=CATEGORICAL_FEATURES, dtype=int)


def train_model(X_train: pd.DataFrame, y_train: pd.Series):
    model = make_pipeline(
        StandardScaler(),
        LogisticRegression(max_iter=1000),
    )
    model.fit(X_train, y_train)
    return model


def evaluate(y_test: pd.Series, xg_test, train_rate: float) -> None:
    """Out-of-sample quality on the current season, against 'every shot = league rate'."""
    baseline = [train_rate] * len(y_test)
    print(
        f"log loss  model {log_loss(y_test, xg_test):.4f}  baseline {log_loss(y_test, baseline):.4f}"
    )
    print(f"ROC AUC   {roc_auc_score(y_test, xg_test):.3f}")

    # calibration: within each tenth of predicted xG, do that many shots actually go in?
    bins = pd.qcut(xg_test, 10, duplicates="drop")
    calib = pd.DataFrame({"xg": xg_test, "goal": y_test.values}).groupby(bins, observed=True).mean()
    print(calib.round(3))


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


def calibrate(df: pd.DataFrame, xg, completed: pd.Series):
    """Scale each completed (season, game type) so its xG sums to its goals."""
    out = xg.copy()
    for (season, game_type), idx in df[completed].groupby(["season", "game_type"]).groups.items():
        rows = df.index.get_indexer(idx)
        factor = df["is_goal"].to_numpy()[rows].sum() / out[rows].sum()
        out[rows] *= factor
        print(f"calibrate {season} type {game_type}: xG x {factor:.4f}")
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
    version = f"{MODEL}-thru-{trained_on[-1]}"  # e.g. lr-v4-thru-20252026
    print(f"train on {trained_on} ({is_train.sum():,} shots), score {current} out of sample")

    model = train_model(X[is_train], y[is_train])
    xg = model.predict_proba(X)[:, 1]

    # quality and drift are judged on the raw model; only what gets written is calibrated
    evaluate(y[~is_train], xg[~is_train.to_numpy()], train_rate=y[is_train].mean())
    by_season(df, xg)
    xg = calibrate(df, xg, is_train)
    if args.write:
        write_predictions(df, xg, version)
