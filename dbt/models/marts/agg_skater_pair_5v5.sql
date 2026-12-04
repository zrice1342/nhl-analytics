-- 5v5 time and shot results for every pair of teammates, per team-season, including each
-- player paired with himself (= his own 5v5 totals for that team). WOWY ("with or
-- without you") comes from differences: A without B = (A, A) - (A, B).
-- Situation is the team_situation macro's '5v5' for both time (intervals) and shots, so
-- "together" and "apart" are measured the same way.
with intervals as (
    select i.game_id, i.team_id, g.season, g.game_type, i.duration_seconds, i.skater_ids
    from {{ ref('fct_on_ice_intervals') }} i
    join {{ ref('stg_games') }} g on g.game_id = i.game_id
    where i.situation = '5v5'
),

pair_toi as (
    select iv.team_id, iv.season, iv.game_type, a.player_id, b.teammate_id,
           sum(iv.duration_seconds) as toi_seconds
    from intervals iv
    cross join lateral unnest(iv.skater_ids) as a(player_id)
    cross join lateral unnest(iv.skater_ids) as b(teammate_id)
    group by 1, 2, 3, 4, 5
),

shot_sides as (
    -- each 5v5 attempt with the skaters of one team on the ice, from that team's side
    select
        s.game_id, s.event_id, o.team_id, s.season, s.game_type,
        o.is_shooting_team, s.is_goal, s.xg,
        array_agg(o.player_id)                  as skater_ids
    from {{ ref('fct_shot_on_ice') }} o
    join {{ ref('fct_shots_xg') }} s
        on s.game_id = o.game_id and s.event_id = o.event_id
    where s.shooter_situation = '5v5'
      and not o.is_goalie
    group by 1, 2, 3, 4, 5, 6, 7, 8
),

pair_shots as (
    select ss.team_id, ss.season, ss.game_type, a.player_id, b.teammate_id,
        count(*) filter (where ss.is_shooting_team)                         as cf,
        count(*) filter (where not ss.is_shooting_team)                     as ca,
        count(*) filter (where ss.is_shooting_team and ss.is_goal)          as gf,
        count(*) filter (where not ss.is_shooting_team and ss.is_goal)      as ga,
        coalesce(sum(ss.xg) filter (where ss.is_shooting_team), 0)          as xgf,
        coalesce(sum(ss.xg) filter (where not ss.is_shooting_team), 0)      as xga
    from shot_sides ss
    cross join lateral unnest(ss.skater_ids) as a(player_id)
    cross join lateral unnest(ss.skater_ids) as b(teammate_id)
    group by 1, 2, 3, 4, 5
)

select
    t.team_id,
    t.season,
    t.game_type,
    t.player_id,
    t.teammate_id,
    t.toi_seconds,
    coalesce(s.cf, 0)               as cf,
    coalesce(s.ca, 0)               as ca,
    coalesce(s.gf, 0)               as gf,
    coalesce(s.ga, 0)               as ga,
    coalesce(s.xgf, 0)::float       as xgf,
    coalesce(s.xga, 0)::float       as xga
from pair_toi t
left join pair_shots s
    on  s.team_id = t.team_id and s.season = t.season and s.game_type = t.game_type
    and s.player_id = t.player_id and s.teammate_id = t.teammate_id
