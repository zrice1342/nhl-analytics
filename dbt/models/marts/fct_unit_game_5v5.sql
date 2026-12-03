with skaters_5v5 as (
    select
        o.game_id,
        o.event_id,
        o.team_id,
        o.player_id,
        o.is_shooting_team,
        case when sk.is_forward then 'F' else 'D' end   as unit_type,
        s.is_fenwick,
        s.is_goal,
        s.xg
    from {{ ref('fct_shot_on_ice') }} o
    join {{ ref('fct_shots_xg') }} s
        on s.game_id = o.game_id and s.event_id = o.event_id
    join {{ ref('fct_skater_game_stats') }} sk
        on sk.game_id = o.game_id and sk.player_id = o.player_id
    where s.is_5v5
      and not o.is_goalie
),

units_per_shot as (
    -- one row per (shot, team, F/D), with the sorted list of players
    select
        game_id,
        event_id,
        team_id,
        unit_type,
        is_shooting_team,
        is_fenwick,
        is_goal,
        xg,
        array_agg(player_id order by player_id)   as player_ids
    from skaters_5v5
    group by game_id, event_id, team_id, unit_type, is_shooting_team, is_fenwick, is_goal, xg
),

standard_units as (
    -- Keep 3F/2D units (98.9% of 5v5 team-shots). Dropped shapes are mostly
    -- penalty transitions, not real lines:
    --   4F-1D: ~63% are a 4F-1D power-play unit still out after the penalty expires
    --   2F-3D: ~52% are a D exiting the penalty box into a 2F-2D PK unit
    -- The rest are injuries/lineup quirks or 1-second clock noise at line changes.
    select *
    from units_per_shot
    where (unit_type = 'F' and cardinality(player_ids) = 3)
       or (unit_type = 'D' and cardinality(player_ids) = 2)
),

shot_units as (
    select
        game_id,
        team_id,
        unit_type,
        array_to_string(player_ids, '-')                                  as unit_key,
        player_ids,
        count(*) filter (where is_shooting_team)                          as cf_5v5,
        count(*) filter (where not is_shooting_team)                      as ca_5v5,
        count(*) filter (where is_shooting_team and is_fenwick)           as ff_5v5,
        count(*) filter (where not is_shooting_team and is_fenwick)       as fa_5v5,
        count(*) filter (where is_shooting_team and is_goal)              as gf_5v5,
        count(*) filter (where not is_shooting_team and is_goal)          as ga_5v5,
        coalesce(sum(xg) filter (where is_shooting_team), 0)              as xgf_5v5,
        coalesce(sum(xg) filter (where not is_shooting_team), 0)          as xga_5v5
    from standard_units
    group by game_id, team_id, unit_type, player_ids
),

-- 5v5 time together. Cut each team-period into elementary intervals at every shift
-- start/end and situation change; within an interval nobody changes, so the sorted
-- set of skaters on the ice is constant. Sum interval lengths per unit.
skater_shifts as (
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

intervals_5v5 as (
    select i.*
    from intervals i
    join {{ ref('fct_situation_segments') }} seg
        on  seg.game_id = i.game_id
        and seg.period  = i.period
        and seg.is_5v5
        and seg.start_seconds <= i.start_seconds
        and i.end_seconds     <= seg.end_seconds
),

on_ice as (
    select
        i.game_id,
        i.team_id,
        i.end_seconds - i.start_seconds                                             as duration_seconds,
        array_agg(s.player_id order by s.player_id) filter (where s.is_forward)     as forward_ids,
        array_agg(s.player_id order by s.player_id) filter (where not s.is_forward) as defense_ids
    from intervals_5v5 i
    join skater_shifts s
        on  s.game_id = i.game_id
        and s.period  = i.period
        and s.team_id = i.team_id
        and s.start_seconds <= i.start_seconds
        and i.end_seconds   <= s.end_seconds
    group by i.game_id, i.team_id, i.period, i.start_seconds, i.end_seconds
),

toi_units as (
    select game_id, team_id, 'F' as unit_type, forward_ids as player_ids, sum(duration_seconds) as toi_5v5_seconds
    from on_ice
    where cardinality(forward_ids) = 3
    group by 1, 2, 3, 4

    union all

    select game_id, team_id, 'D', defense_ids, sum(duration_seconds)
    from on_ice
    where cardinality(defense_ids) = 2
    group by 1, 2, 3, 4
)

select
    coalesce(s.game_id, t.game_id)                                  as game_id,
    g.season,
    g.game_type,
    coalesce(s.team_id, t.team_id)                                  as team_id,
    coalesce(s.unit_type, t.unit_type)                              as unit_type,
    array_to_string(coalesce(s.player_ids, t.player_ids), '-')      as unit_key,
    coalesce(s.player_ids, t.player_ids)                            as player_ids,
    coalesce(t.toi_5v5_seconds, 0)                                  as toi_5v5_seconds,
    coalesce(s.cf_5v5, 0)                                           as cf_5v5,
    coalesce(s.ca_5v5, 0)                                           as ca_5v5,
    coalesce(s.ff_5v5, 0)                                           as ff_5v5,
    coalesce(s.fa_5v5, 0)                                           as fa_5v5,
    coalesce(s.gf_5v5, 0)                                           as gf_5v5,
    coalesce(s.ga_5v5, 0)                                           as ga_5v5,
    coalesce(s.xgf_5v5, 0)                                          as xgf_5v5,
    coalesce(s.xga_5v5, 0)                                          as xga_5v5
from shot_units s
full outer join toi_units t
    on  t.game_id    = s.game_id
    and t.team_id    = s.team_id
    and t.unit_type  = s.unit_type
    and t.player_ids = s.player_ids
join {{ ref('stg_games') }} g
    on g.game_id = coalesce(s.game_id, t.game_id)
