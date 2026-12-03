{{ config(severity='error', warn_if='>0', error_if='>100') }}

-- Shift-summed TOI should match boxscore TOI per player-game.
-- Known source defects (overlapping shift corrections): ~0.025 per game
-- (8 at 359 games; 33 at 1,341 games). Games with no shift data are excluded
-- (see assert_shift_data_coverage). error_if ~3x the expected count.
with shift_toi as (
    select game_id, player_id, sum(duration_seconds) as shift_toi_seconds
    from {{ ref('stg_shifts') }}
    group by 1, 2
),

boxscore_toi as (
    select game_id, player_id, toi_seconds from {{ ref('stg_skater_game_stats') }}
    union all
    select game_id, player_id, toi_seconds from {{ ref('stg_goalie_game_stats') }}
)

select
    b.game_id,
    b.player_id,
    b.toi_seconds                                       as boxscore_toi_seconds,
    s.shift_toi_seconds,
    coalesce(s.shift_toi_seconds, 0) - b.toi_seconds    as diff_seconds
from boxscore_toi b
join {{ ref('dim_games') }} g
    on g.game_id = b.game_id
left join shift_toi s
    on s.game_id = b.game_id and s.player_id = b.player_id
where g.has_shift_data
  and b.toi_seconds > 0
  and abs(coalesce(s.shift_toi_seconds, 0) - b.toi_seconds) > 60