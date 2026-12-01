{{ config(severity='error', warn_if='>0', error_if='>25') }}

-- Shift-summed TOI should match boxscore TOI per player-game.
-- ~8 known source defects (overlapping shift corrections) are tolerated;
-- more than 25 means something systemic broke.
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
left join shift_toi s
    on s.game_id = b.game_id and s.player_id = b.player_id
where b.toi_seconds > 0
  and abs(coalesce(s.shift_toi_seconds, 0) - b.toi_seconds) > 60
