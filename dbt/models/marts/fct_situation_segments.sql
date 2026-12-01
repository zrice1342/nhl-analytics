with games as (
    select game_id
    from {{ ref('stg_games') }}
    where game_type in (2, 3)
      and game_state = 'OFF'
),

events as (
    select
        p.game_id,
        p.period,
        p.period_seconds,
        p.sort_order,
        p.situation_code,
        p.away_skaters,
        p.home_skaters,
        p.away_goalie_in_net,
        p.home_goalie_in_net,
        lead(p.period_seconds) over (
            partition by p.game_id, p.period
            order by p.period_seconds, p.sort_order
        ) as next_event_seconds
    from {{ ref('stg_plays') }} p
    join games g on g.game_id = p.game_id
    where p.period_type <> 'SO'
)

-- Each event's situation holds until the next event in the same period.
-- Known limitation: penalty expiries have no event, so ~1.5% of true 5v5
-- time is labelled PP/PK until the next whistle (measured against shifts).
select
    game_id,
    period,
    period_seconds                              as start_seconds,
    next_event_seconds                          as end_seconds,
    next_event_seconds - period_seconds         as duration_seconds,
    situation_code,
    away_skaters,
    home_skaters,
    away_goalie_in_net,
    home_goalie_in_net,
    situation_code = '1551'                     as is_5v5
from events
where next_event_seconds > period_seconds
