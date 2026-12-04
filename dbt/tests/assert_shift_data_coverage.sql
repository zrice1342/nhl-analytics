{{ config(severity='warn', warn_if='>0') }}

-- Games the NHL API has no shift chart for (HTTP 200, empty list). On-ice stats skip
-- them via dim_games.has_shift_data, so this warns instead of failing the build: the
-- gap is the NHL's, and ingest/fetch.py asks again every run in case it gets filled.
-- Known as of 2026-12-04: 57 games in 2024-25 (Apr 8-15 2025) and 137 in 2026-27.
select game_id, season, game_date
from {{ ref('dim_games') }}
where not has_shift_data
