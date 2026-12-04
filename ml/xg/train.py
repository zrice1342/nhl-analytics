import argparse
import os
from datetime import date

import pandas as pd
import psycopg
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

TEST_START = date(2025, 2, 1)
# trains on and writes to the warehouse; Neon only gets the finished tables (ingest/publish.py)
WAREHOUSE_URL = os.environ.get("WAREHOUSE_URL", "postgresql://nhl:nhl@localhost:5433/warehouse")
MODEL_VERSION = "lr-v3"


TRAINING_QUERY = """
    select
        game_id,
        event_id,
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


def evaluate(model, X_test, y_test, train_rate: float, game_type: pd.Series) -> None:
    xg = model.predict_proba(X_test)[:, 1]
    baseline = [train_rate] * len(y_test)

    print(f"log loss  model {log_loss(y_test, xg):.4f}  baseline {log_loss(y_test, baseline):.4f}")
    print(f"ROC AUC   {roc_auc_score(y_test, xg):.3f}")
    print(f"goals {y_test.sum()}  xG {xg.sum():.1f}")

    bins = pd.qcut(xg, 10, duplicates="drop")
    calib = pd.DataFrame({"xg": xg, "goal": y_test.values}).groupby(bins, observed=True).mean()
    print(calib.round(3))

    by_type = (
        pd.DataFrame({"game_type": game_type.values, "goal": y_test.values, "xg": xg})
        .groupby("game_type")
        .agg(shots=("goal", "size"), goals=("goal", "sum"), xg=("xg", "sum"))
    )
    by_type["goals_per_xg"] = by_type["goals"] / by_type["xg"]
    print(by_type.round(3))


def write_predictions(df: pd.DataFrame, xg) -> None:
    rows = zip(df["game_id"].tolist(), df["event_id"].tolist(), xg.tolist())

    with psycopg.connect(WAREHOUSE_URL, autocommit=True) as conn, conn.transaction():
        conn.execute("truncate ml.shot_xg")
        with conn.cursor().copy(
            "copy ml.shot_xg (game_id, event_id, xg, model_version) from stdin"
        ) as copy:
            for game_id, event_id, p in rows:
                copy.write_row((game_id, event_id, p, MODEL_VERSION))

    print(f"wrote {len(df):,} predictions to ml.shot_xg ({MODEL_VERSION})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train and evaluate the xG model.")
    parser.add_argument(
        "--write",
        action="store_true",
        help="refit on all data and overwrite ml.shot_xg",
    )
    args = parser.parse_args()

    df = load_shots()
    X = build_features(df)
    y = df["is_goal"].astype(int)

    is_test = df["game_date"] >= TEST_START
    X_train, X_test = X[~is_test], X[is_test]
    y_train, y_test = y[~is_test], y[is_test]

    model = train_model(X_train, y_train)
    evaluate(
        model, X_test, y_test, train_rate=y_train.mean(), game_type=df.loc[is_test, "game_type"]
    )
    if args.write:
        final_model = train_model(X, y)
        write_predictions(df, final_model.predict_proba(X)[:, 1])
