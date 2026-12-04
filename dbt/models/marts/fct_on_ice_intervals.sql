{{ config(materialized='view') }}
-- Who is on the ice, and in what situation, for every moment of every game with
-- shift data. Each team-period is cut into elementary intervals at every shift
-- start/end and situation change; inside an interval nobody changes, so the set of
-- skaters is constant. Situation is from this team's point of view, via the
-- team_situation macro (5v5 / pp / pk / other; a pulled goalie's extra attacker
-- doesn't count toward the skater advantage).
-- A view, not a table: ~1M rows of arrays would cost ~100 MB of Neon storage, and
-- only the unit and situation models read it.
with skater_shifts as (
    select sh.game_id, sh.period, sh.team_id, sh.player_id, sh.start_seconds, sh.end_seconds, sk.is_forward
    from {{ ref('stg_shifts') }} sh
    join {{ ref('fct_skater_game_stats') }} sk          -- skaters only: drops goalies
        on sk.game_id = sh.game_id and sk.player_id = sh.player_id
    where sh.end_seconds > sh.start_seconds
),

boundaries as (
    select game_id, period, team_id, start_seconds as t from skater_shifts
    union
    select game_id, period, team_id, end_seconds from skater_shifts
    union
    select seg.game_id, seg.period, tm.team_id, v.t
    from {{ ref('fct_situation_segments') }} seg
    join (select distinct game_id, team_id from skater_shifts) tm
        on tm.game_id = seg.game_id
    cross join lateral (values (seg.start_seconds), (seg.end_seconds)) v(t)
),

intervals as (
    select
        game_id,
        period,
        team_id,
        t                                                                   as start_seconds,
        lead(t) over (partition by game_id, period, team_id order by t)    as end_seconds
    from boundaries
),

-- materialized = an optimization fence: label each interval with its situation BEFORE
-- joining skaters. The planner underestimates skater_shifts ~70x (game_id and player_id
-- are correlated join keys), and without the fence it can pick a plan that range-joins
-- every interval x skater row against the segments: minutes become an hour.
classified as materialized (
    select
        i.*,
        {{ team_situation(
            'case when i.team_id = g.home_team_id then seg.home_skaters else seg.away_skaters end',
            'case when i.team_id = g.home_team_id then seg.away_skaters else seg.home_skaters end',
            'case when i.team_id = g.home_team_id then seg.home_goalie_in_net else seg.away_goalie_in_net end',
            'case when i.team_id = g.home_team_id then seg.away_goalie_in_net else seg.home_goalie_in_net end'
        ) }} as situation
    from intervals i
    join {{ ref('fct_situation_segments') }} seg
        on  seg.game_id = i.game_id
        and seg.period  = i.period
        and seg.start_seconds <= i.start_seconds
        and i.end_seconds     <= seg.end_seconds
    join {{ ref('stg_games') }} g
        on g.game_id = i.game_id
)

select
    c.game_id,
    c.team_id,
    c.period,
    c.start_seconds,
    c.end_seconds,
    c.end_seconds - c.start_seconds                                               as duration_seconds,
    c.situation,
    array_agg(s.player_id order by s.player_id)                                   as skater_ids,
    array_agg(s.player_id order by s.player_id) filter (where s.is_forward)       as forward_ids,
    array_agg(s.player_id order by s.player_id) filter (where not s.is_forward)   as defense_ids
from classified c
join skater_shifts s
    on  s.game_id = c.game_id
    and s.period  = c.period
    and s.team_id = c.team_id
    and s.start_seconds <= c.start_seconds
    and c.end_seconds   <= s.end_seconds
group by c.game_id, c.team_id, c.period, c.start_seconds, c.end_seconds, c.situation
