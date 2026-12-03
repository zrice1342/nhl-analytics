{{ config(severity='error', warn_if='>57', error_if='>100') }}

-- 57 regular-season games (2024021235-2024021291, Apr 8-15 2025) have no shift
-- data in the NHL API: HTTP 200 with an empty payload (re-checked 2026-12-03).
-- On-ice models exclude them via dim_games.has_shift_data.
-- More than 57 means a NEW gap appeared: investigate before trusting on-ice stats.
select game_id, game_date
from {{ ref('dim_games') }}
where not has_shift_data