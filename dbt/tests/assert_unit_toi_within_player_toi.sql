{{ config(severity='error', warn_if='>0', error_if='>50') }}

-- A player's 5v5 time with all his lines (or pairs) can't exceed his own 5v5 TOI:
-- the units are disjoint in time. Allow 1 s of rounding per game.
with unit_toi as (
    select u.game_id, pid.player_id, u.unit_type, sum(u.toi_5v5_seconds) as unit_toi_seconds
    from {{ ref('fct_unit_game_5v5') }} u
    cross join lateral unnest(u.player_ids) as pid(player_id)
    group by 1, 2, 3
)

select
    ut.game_id,
    ut.player_id,
    ut.unit_type,
    ut.unit_toi_seconds,
    o.toi_5v5_seconds
from unit_toi ut
join {{ ref('fct_skater_game_on_ice') }} o
    on o.game_id = ut.game_id and o.player_id = ut.player_id
where ut.unit_toi_seconds > o.toi_5v5_seconds + 1
