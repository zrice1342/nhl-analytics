{{ config(severity='error', warn_if='>0', error_if='>120') }}

-- Each team's skaters should sum to 5x the game's 5v5 time.
-- Tolerance: 60s (overlapping shift corrections, 1-second change noise).
with team_5v5 as (
    select game_id, sum(duration_seconds) as seconds_5v5
    from {{ ref('fct_situation_segments') }}
    where is_5v5
    group by 1
),

skater_sum as (
    select game_id, team_id, sum(toi_5v5_seconds) as skater_seconds
    from {{ ref('fct_skater_game_on_ice') }}
    group by 1, 2
)

select s.game_id, s.team_id, s.skater_seconds, 5 * t.seconds_5v5 as expected
from skater_sum s
join team_5v5 t on t.game_id = s.game_id
where abs(s.skater_seconds - 5 * t.seconds_5v5) > 60
