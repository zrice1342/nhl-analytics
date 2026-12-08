# HockeygDB (Hockey Geek Database)
 end-to-end NHL analytics app: a data pipeline, an expected-goals model, an API and a web UI, built on the full 2024-25 season.\
![CI](https://github.com/zrice1342/nhl-analytics/actions/workflows/ci.yml/badge.svg)

## Data Shown 
A skater leaderboard: box score plus advanced stats (CF%, xGF%, relative metrics, per-60 rates), sortable and filterable, with stat definitions in tooltips.\
A player page: a game log, a rolling 5-game 5v5 xGF% chart, and a shot map shaded by xG share per zone.\
A Regular season / Playoffs toggle, with the state kept in the URL so any view can be shared.\


## Architecture
 ```mermaid
flowchart LR
    NHL[NHL public APIs] -->|httpx, idempotent| RAW[(raw jsonb<br/>Postgres / Neon)]
    RAW -->|dbt| STG[staging] -->|dbt| MARTS[(marts)]
    MARTS -->|pandas + scikit-learn| ML[xG model] -->|COPY| MLT[(ml.shot_xg)] -->|dbt| MARTS
    MARTS -->|read-only role| API[FastAPI] --> WEB[React + Vite]
    CI[GitHub Actions] -.->|ruff, pytest, eslint, tsc, dbt parse| API
```

## Current Data 
-1,398 NHL games: 1,312 regular season + 86 playoff.\
-454k play-by-play events, 1.02M shifts, 167k shot attempts, 50k skater-games, 1,046 players.\
-ELT: raw API responses are stored unchanged as jsonb, append-only, with an idempotent load. dbt turns them into staging, then marts. The raw layer means the pipeline can be rebuilt from scratch without calling the API again.\

## Data Quality 
-Reconciliation tests across independent NHL sources: goals match between play-by-play, the boxscore and the score feed; shift-summed TOI matches boxscore TOI; on-ice skater counts match the situation codes.\
-A finding: the NHL API has no shift data for 57 games (Apr 8–15, 2025), returning HTTP 200 with an empty payload, confirmed by re-requesting. Those games are flagged, not zero-filled: on-ice stats are null ("unknown, not zero"), box score stats are kept, and a guard test fails if a new gap appears.\
-Rate-based thresholds: known source defects, like 1-second clock resolution at line changes, are tolerated at measured per-game rates. Scaling to 4× the data showed the rates were stable (0.167 → 0.169 per game), which is how the 57-game gap stood out.\
-Coordinate normalization checked empirically: 97.5% of shots land in the attacking half after the flip, and the left/right side was confirmed with Ovechkin's one-timer spot.\

## xG Model
-Gradient-boosted trees (scikit-learn HistGradientBoostingClassifier, fixed seed so nightly reruns give identical xG). Features: distance, angle, shot type, skater counts on each side, strength state, rebound type (quick / rebound / second chance), score state, and what happened just before the shot (time since and type of the previous event, how far and fast the play moved, east-west movement, the angle swing on rebounds).\
-Trained on completed seasons only; the current season is scored out of sample. Completed seasons are then scaled per strength partition (5v5, PP, PK, other) so xG = goals.\
-2026-27, out of sample: log loss 0.2211 vs. a 0.2577 baseline, ROC AUC 0.778 (the logistic regression it replaced: 0.758), every xG band within ~10% of actual goals.\
-Caught a target leak: the "unknown" shot type existed only on goals, so it was imputed.\
-The playoff finding: calibrated at 0.997 goals per xG in the playoffs, so no playoff feature is needed. Playoff shooting % is lower because teams allow lower-quality shots, not because the same shots convert less.\

## Engineering Decisions
-A read-only database role for the API (and for CI): least privilege.\
-Materializations chosen by measurement: fct_shot_on_ice as a view freed 22% of storage at the same wall-clock build time; stg_plays as a table cut a full build from 8 minutes to ~35 s.\
-CI doesn't run dbt build against the shared database, so an unmerged branch can never overwrite the production marts.\
-Zone shading instead of a smoothed heat map: a player's season is 36–136 shots, too few for an honest density estimate.\
-Additive counts are stored and ratios derived at display time, so rolling and season stats are computed correctly (sums, not averages of percentages).\

## Limitations and Next Steps 
-A single season. Multi-season data needs a storage redesign (a local warehouse + Neon for serving).\
-No event for penalty expiry, so ~1.5% of 5v5 time is mislabelled.\
-No passing data in the public API, so no shot assists or zone entries, which need manual tracking.\
-The free tier sleeps, hence the slow first load.\
-Next: scheduled incremental ingest, a strength-split model (PP/PK stats, playmaking), RAPM.\