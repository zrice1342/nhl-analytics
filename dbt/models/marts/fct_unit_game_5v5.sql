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
)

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
