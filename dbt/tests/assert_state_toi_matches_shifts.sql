{{ config(severity='error', error_if='>10') }}

-- The scoring breakdown's three game states split a player's ice time without losing or
-- double-counting any: per game they add up to his shift-chart TOI. (Two players in
-- 2025021117 have overlapping shifts in the NHL's data; a handful like that is tolerated.)
with states as (
    select game_id, player_id, sum(toi_seconds) as toi
    from {{ ref('fct_skater_game_state') }}
    where has_shift_data
    group by 1, 2
),

shifts as (
    select game_id, player_id, sum(end_seconds - start_seconds) as toi
    from {{ ref('stg_shifts') }}
    group by 1, 2
)

select s.game_id, s.player_id, s.toi as state_toi, sh.toi as shift_toi
from states s
left join shifts sh using (game_id, player_id)
where abs(s.toi - coalesce(sh.toi, 0)) > 1
