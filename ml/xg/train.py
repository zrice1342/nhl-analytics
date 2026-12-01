import os
from datetime import date

import pandas as pd
import psycopg

from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import log_loss, roc_auc_score


TEST_START = date(2025, 2, 1)
DATABASE_URL = os.environ["DATABASE_URL"]


TRAINING_QUERY = """
    select
        game_id,
        event_id,
        game_date,
        is_goal,
        shot_distance_ft,
        shot_angle_deg,
        shot_type,
        strength_state
    from analytics_marts.fct_shots
    where is_fenwick
      and strength_state <> 'empty_net'
"""


def load_shots() -> pd.DataFrame:
    with psycopg.connect(DATABASE_URL) as conn:
        cur = conn.execute(TRAINING_QUERY)
        rows = cur.fetchall()
        columns = [c.name for c in cur.description]
    return pd.DataFrame(rows, columns=columns)


NUMERIC_FEATURES = ["shot_distance_ft", "shot_angle_deg"]
CATEGORICAL_FEATURES = ["shot_type", "strength_state"]


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES].copy()
    X["shot_type"] = X["shot_type"].fillna("wrist")
    return pd.get_dummies(X, columns=CATEGORICAL_FEATURES, dtype=int)


def train_model(X_train: pd.DataFrame, y_train: pd.Series):
    model = make_pipeline(
        StandardScaler(),
        LogisticRegression(max_iter=1000),
    )
    model.fit(X_train, y_train)
    return model

def evaluate(model, X_test: pd.DataFrame, y_test: pd.Series, train_rate: float) -> None:
    xg = model.predict_proba(X_test)[:, 1]
    baseline = [train_rate] * len(y_test)

    print(f"log loss  model {log_loss(y_test, xg):.4f}  baseline {log_loss(y_test, baseline):.4f}")
    print(f"ROC AUC   {roc_auc_score(y_test, xg):.3f}")
    print(f"goals {y_test.sum()}  xG {xg.sum():.1f}")

    bins = pd.qcut(xg, 10, duplicates="drop")
    calib = pd.DataFrame({"xg": xg, "goal": y_test.values}).groupby(bins, observed=True).mean()
    print(calib.round(3))


if __name__ == "__main__":
    df = load_shots()
    X = build_features(df)
    y = df["is_goal"].astype(int)

    is_test = df["game_date"] >= TEST_START
    X_train, X_test = X[~is_test], X[is_test]
    y_train, y_test = y[~is_test], y[is_test]

    model = train_model(X_train, y_train)
    evaluate(model, X_test, y_test, train_rate=y_train.mean())

