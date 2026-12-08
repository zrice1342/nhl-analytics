with games as (
    select game_id, game_type
    from {{ ref('stg_games') }}
    where game_type in (2, 3)
      and game_state in ('FINAL', 'OFF')  -- FINAL: up ~5 min after the horn; corrections arrive by re-fetch
),

plays as (
    select
        p.game_id,
        g.game_type,
        p.period,
        p.period_seconds,
        p.sort_order,
        p.event_type,
        p.penalty_minutes,
        p.situation_code,
        p.away_skaters,
        p.home_skaters,
        p.away_goalie_in_net,
        p.home_goalie_in_net
    from {{ ref('stg_plays') }} p
    join games g on g.game_id = p.game_id
    where p.period_type <> 'SO'
),

-- The skater count also changes at moments that have no play-by-play event:
-- a penalty running out and a goalie going to the bench for an extra attacker.
-- Each event's situationCode only says what the situation was at that event, so
-- without these extra boundaries a power play would last until the next whistle.
penalty_expiries as (
    -- minors, double minors and majors put a team short-handed (0-minute penalty
    -- shots and 10-minute misconducts don't). A penalty that runs past the end
    -- of the period finishes in the next one.
    select
        game_id,
        case when period_seconds + penalty_minutes * 60 > period_length then period + 1 else period end as period,
        case when period_seconds + penalty_minutes * 60 > period_length
             then period_seconds + penalty_minutes * 60 - period_length
             else period_seconds + penalty_minutes * 60 end                                           as t
    from (
        select
            *,
            -- regular-season overtime is 5 minutes; every other period is 20
            case when period > 3 and game_type = 2 then 300 else 1200 end as period_length
        from plays
        where event_type = 'penalty'
          and penalty_minutes in (2, 4, 5)
    ) pen
),

goalie_changes as (
    -- goalie shift starts and ends: pulls for an extra attacker, and returns
    select sh.game_id, sh.period, v.t
    from {{ ref('stg_shifts') }} sh
    join {{ ref('stg_goalie_game_stats') }} gs
        on gs.game_id = sh.game_id and gs.player_id = sh.player_id
    join games g on g.game_id = sh.game_id
    cross join lateral (values (sh.start_seconds), (sh.end_seconds)) v(t)
),

boundaries as (
    select game_id, period, t from penalty_expiries
    union
    select game_id, period, t from goalie_changes
),

-- One ordered stream of real events and extra boundaries per game-period. A
-- boundary sorts before any event at the same second, so one that lands on a real
-- event just makes an empty segment (dropped below).
stream as (
    select game_id, period, period_seconds as t, 1 as is_event, sort_order, situation_code
    from plays
    union all
    select game_id, period, t, 0, null, null
    from boundaries
),

numbered as (
    select
        *,
        -- for a boundary: how many real events came before it, so the next real
        -- event is number (that + 1)
        count(*) filter (where is_event = 1) over w                         as events_so_far,
        lead(t) over w                                                      as next_t
    from stream
    window w as (partition by game_id, period order by t, is_event, sort_order
                 rows between unbounded preceding and current row)
),

events_indexed as (
    select
        p.*,
        row_number() over (partition by game_id, period order by period_seconds, sort_order) as event_number
    from plays p
),

segments as (
    -- a real event keeps its own situation; a boundary takes the situation of the
    -- next real event, i.e. the state once the change has happened
    select
        n.game_id,
        n.period,
        n.t                                                     as start_seconds,
        n.next_t                                                as end_seconds,
        coalesce(n.situation_code, nxt.situation_code)          as situation_code
    from numbered n
    left join events_indexed nxt
        on  n.is_event = 0
        and nxt.game_id = n.game_id
        and nxt.period = n.period
        and nxt.event_number = n.events_so_far + 1
    where n.next_t > n.t
      and (n.is_event = 1 or nxt.situation_code is not null)   -- boundary after the last event: nothing to label
)

-- Measured against NHL.com: with the extra boundaries, 5v5 / PP / PK time per game
-- for full-coverage regulars lands within a few seconds of the official numbers.
--
-- 5v5 = five skaters AND a goalie in net on both sides (code 1551), as NHL.com counts
-- it. Any time a goalie is on the bench (6v5 late in a game, or during a delayed
-- penalty) is not 5v5. MoneyPuck's 5on5 runs ~1.6% longer (2026-27 to Dec 6: 597.2 vs
-- 587.6 team-hours) with total time and 5on4 / 4on5 time matching ours to 0.2 h, so the
-- difference is how goalie-pulled time is classed; neither "count all 6v5" (+5 h) nor
-- "count delayed-penalty pulls" (-7 h) reproduces it exactly.
select
    game_id,
    period,
    start_seconds,
    end_seconds,
    end_seconds - start_seconds                         as duration_seconds,
    situation_code,
    substr(situation_code, 2, 1)::smallint              as away_skaters,
    substr(situation_code, 3, 1)::smallint              as home_skaters,
    substr(situation_code, 1, 1)::smallint              as away_goalie_in_net,
    substr(situation_code, 4, 1)::smallint              as home_goalie_in_net,
    situation_code = '1551'                             as is_5v5
from segments
