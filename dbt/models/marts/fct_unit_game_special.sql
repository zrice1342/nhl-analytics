-- Power-play and penalty-kill units per game: every skater on the ice as one unit
-- (PP units are usually 4F-1D or 3F-2D, PK units 2F-2D), not split into F and D.
-- Same method as fct_unit_game_5v5: shot counts from on-ice players at each shot,
-- time together from the shared on-ice intervals.
with shots_special as (
    select
        o.game_id,
        o.event_id,
        o.team_id,
        o.player_id,
        o.is_shooting_team,
        s.is_fenwick,
        s.is_goal,
        s.xg,
        -- shooter_situation is from the shooter's side; flip it for the defending team
        case
            when o.is_shooting_team = (s.shooter_situation = 'pp') then 'pp'
            else 'pk'
        end                                                 as situation
    from {{ ref('fct_shot_on_ice') }} o
    join {{ ref('fct_shots_xg') }} s
        on s.game_id = o.game_id and s.event_id = o.event_id
    where not o.is_goalie
      and s.shooter_situation in ('pp', 'pk')
),

units_per_shot as (
    select
        game_id, event_id, team_id, situation, is_shooting_team, is_fenwick, is_goal, xg,
        array_agg(player_id order by player_id)            as player_ids
    from shots_special
    group by game_id, event_id, team_id, situation, is_shooting_team, is_fenwick, is_goal, xg
),

shot_units as (
    select
        game_id,
        team_id,
        situation,
        player_ids,
        count(*) filter (where is_shooting_team)                  as cf,
        count(*) filter (where not is_shooting_team)              as ca,
        count(*) filter (where is_shooting_team and is_goal)      as gf,
        count(*) filter (where not is_shooting_team and is_goal)  as ga,
        coalesce(sum(xg) filter (where is_shooting_team), 0)      as xgf,
        coalesce(sum(xg) filter (where not is_shooting_team), 0)  as xga
    from units_per_shot
    where cardinality(player_ids) between 3 and 5
    group by game_id, team_id, situation, player_ids
),

toi_units as (
    select game_id, team_id, situation, skater_ids as player_ids, sum(duration_seconds) as toi_seconds
    from {{ ref('fct_on_ice_intervals') }}
    where situation in ('pp', 'pk')
      and cardinality(skater_ids) between 3 and 5
    group by 1, 2, 3, 4
)

select
    coalesce(s.game_id, t.game_id)                                  as game_id,
    g.season,
    g.game_type,
    coalesce(s.team_id, t.team_id)                                  as team_id,
    upper(coalesce(s.situation, t.situation))                       as unit_type,
    array_to_string(coalesce(s.player_ids, t.player_ids), '-')      as unit_key,
    coalesce(s.player_ids, t.player_ids)                            as player_ids,
    coalesce(t.toi_seconds, 0)                                      as toi_seconds,
    coalesce(s.cf, 0)                                               as cf,
    coalesce(s.ca, 0)                                               as ca,
    coalesce(s.gf, 0)                                               as gf,
    coalesce(s.ga, 0)                                               as ga,
    coalesce(s.xgf, 0)                                              as xgf,
    coalesce(s.xga, 0)                                              as xga
from shot_units s
full outer join toi_units t
    on  t.game_id    = s.game_id
    and t.team_id    = s.team_id
    and t.situation  = s.situation
    and t.player_ids = s.player_ids
join {{ ref('stg_games') }} g
    on g.game_id = coalesce(s.game_id, t.game_id)
