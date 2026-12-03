{{ config(materialized='view') }}
with shots as (
    select game_id, event_id, period, period_seconds, is_goal, shooting_team_id
    from {{ ref('fct_shots') }}
),

goalies as (
    select game_id, player_id
    from {{ ref('stg_goalie_game_stats') }}
),

on_ice as (
    -- Boundary rule validated against situation codes (99.8%+ match):
    --   goals end shifts      -> on ice if start <  t <= end
    --   other events are live -> on ice if start <= t <  end
    select distinct
        s.game_id,
        s.event_id,
        sh.player_id,
        sh.team_id
    from shots s
    join {{ ref('stg_shifts') }} sh
        on  sh.game_id = s.game_id
        and sh.period  = s.period
        and (
               (s.is_goal     and sh.start_seconds <  s.period_seconds and s.period_seconds <= sh.end_seconds)
            or (not s.is_goal and sh.start_seconds <= s.period_seconds and s.period_seconds <  sh.end_seconds)
        )
)

select
    o.game_id,
    o.event_id,
    o.player_id,
    o.team_id,
    o.team_id = s.shooting_team_id      as is_shooting_team,
    g.player_id is not null             as is_goalie
from on_ice o
join shots s
    on s.game_id = o.game_id and s.event_id = o.event_id
left join goalies g
    on g.game_id = o.game_id and g.player_id = o.player_id
