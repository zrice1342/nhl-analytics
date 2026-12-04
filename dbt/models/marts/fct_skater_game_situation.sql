{{ config(materialized='view') }}
-- One row per skater-game-situation (5v5 / pp / pk / other, from his team's side).
-- Scoring is classified by the situation code at the goal, the same source as TOI
-- and on-ice shots, so per-60 rates are consistent. Games without NHL shift data
-- keep their scoring but have null TOI and on-ice counts ("unknown, not zero").
-- A view: only agg_skater_season_situation reads it.
with situations as (
    select unnest(array['5v5', 'pp', 'pk', 'other']) as situation
),

player_games as (
    select sk.game_id, sk.player_id, sk.team_id, sk.season, sk.game_type, g.has_shift_data
    from {{ ref('fct_skater_game_stats') }} sk
    join {{ ref('dim_games') }} g on g.game_id = sk.game_id
),

team_segments as (
    select
        seg.game_id,
        seg.period,
        seg.start_seconds,
        seg.end_seconds,
        side.team_id,
        {{ team_situation('side.own', 'side.opp', 'side.own_goalie', 'side.opp_goalie') }} as situation
    from {{ ref('fct_situation_segments') }} seg
    join {{ ref('stg_games') }} g on g.game_id = seg.game_id
    cross join lateral (values
        (g.home_team_id, seg.home_skaters, seg.away_skaters, seg.home_goalie_in_net, seg.away_goalie_in_net),
        (g.away_team_id, seg.away_skaters, seg.home_skaters, seg.away_goalie_in_net, seg.home_goalie_in_net)
    ) as side(team_id, own, opp, own_goalie, opp_goalie)
),

toi as (
    -- overlap of each shift with each segment: equal to summing the shared on-ice
    -- intervals per player, but far cheaper than scanning that view
    select
        sh.game_id,
        sh.player_id,
        ts.situation,
        sum(least(sh.end_seconds, ts.end_seconds) - greatest(sh.start_seconds, ts.start_seconds)) as toi_seconds
    from {{ ref('stg_shifts') }} sh
    join team_segments ts
        on  ts.game_id = sh.game_id
        and ts.period  = sh.period
        and ts.team_id = sh.team_id
        and ts.start_seconds < sh.end_seconds
        and sh.start_seconds < ts.end_seconds
    group by 1, 2, 3
),

shot_situation as (
    select * from {{ ref('fct_shots_xg') }}
),

on_ice as (
    select
        o.game_id,
        o.player_id,
        case
            when s.shooter_situation in ('5v5', 'other') then s.shooter_situation
            when o.is_shooting_team then s.shooter_situation
            when s.shooter_situation = 'pp' then 'pk'
            else 'pp'
        end                                                         as situation,
        count(*) filter (where o.is_shooting_team)                  as cf,
        count(*) filter (where not o.is_shooting_team)              as ca,
        count(*) filter (where o.is_shooting_team and s.is_goal)    as gf,
        count(*) filter (where not o.is_shooting_team and s.is_goal) as ga,
        coalesce(sum(s.xg) filter (where o.is_shooting_team), 0)    as xgf,
        coalesce(sum(s.xg) filter (where not o.is_shooting_team), 0) as xga
    from {{ ref('fct_shot_on_ice') }} o
    join shot_situation s
        on s.game_id = o.game_id and s.event_id = o.event_id
    where not o.is_goalie
    group by 1, 2, 3
),

individual_shots as (
    select
        game_id,
        shooter_player_id                       as player_id,
        shooter_situation                       as situation,
        count(*) filter (where is_fenwick)      as individual_fenwick,
        coalesce(sum(xg), 0)                    as ixg
    from shot_situation
    group by 1, 2, 3
),

goal_situation as (
    -- official goals, classified by the situation code of the matching goal event
    select
        gl.game_id,
        gl.scorer_player_id,
        gl.primary_assist_player_id,
        gl.secondary_assist_player_id,
        coalesce(s.shooter_situation, 'other')  as situation
    from {{ ref('stg_goals') }} gl
    left join shot_situation s
        on  s.game_id = gl.game_id
        and s.period = gl.period
        and s.period_seconds = gl.period_seconds
        and s.shooter_player_id = gl.scorer_player_id
        and s.is_goal
    where not gl.is_shootout
),

credits as (
    select game_id, player_id, situation,
        count(*) filter (where credit = 'G')    as goals,
        count(*) filter (where credit = 'A1')   as primary_assists,
        count(*) filter (where credit = 'A2')   as secondary_assists
    from (
        select game_id, scorer_player_id as player_id, situation, 'G' as credit from goal_situation
        union all
        select game_id, primary_assist_player_id, situation, 'A1' from goal_situation
        where primary_assist_player_id is not null
        union all
        select game_id, secondary_assist_player_id, situation, 'A2' from goal_situation
        where secondary_assist_player_id is not null
    ) c
    group by 1, 2, 3
)

select
    pg.game_id,
    pg.player_id,
    pg.team_id,
    pg.season,
    pg.game_type,
    pg.has_shift_data,
    st.situation,
    coalesce(c.goals, 0)                                                as goals,
    coalesce(c.primary_assists, 0)                                      as primary_assists,
    coalesce(c.secondary_assists, 0)                                    as secondary_assists,
    coalesce(c.goals + c.primary_assists + c.secondary_assists, 0)     as points,
    coalesce(i.individual_fenwick, 0)                                   as individual_fenwick,
    coalesce(i.ixg, 0)                                                  as ixg,
    case when pg.has_shift_data then coalesce(t.toi_seconds, 0) end     as toi_seconds,
    case when pg.has_shift_data then coalesce(o.cf, 0) end              as cf,
    case when pg.has_shift_data then coalesce(o.ca, 0) end              as ca,
    case when pg.has_shift_data then coalesce(o.gf, 0) end              as gf,
    case when pg.has_shift_data then coalesce(o.ga, 0) end              as ga,
    case when pg.has_shift_data then coalesce(o.xgf, 0) end             as xgf,
    case when pg.has_shift_data then coalesce(o.xga, 0) end             as xga
from player_games pg
cross join situations st
left join toi t
    on t.game_id = pg.game_id and t.player_id = pg.player_id and t.situation = st.situation
left join on_ice o
    on o.game_id = pg.game_id and o.player_id = pg.player_id and o.situation = st.situation
left join individual_shots i
    on i.game_id = pg.game_id and i.player_id = pg.player_id and i.situation = st.situation
left join credits c
    on c.game_id = pg.game_id and c.player_id = pg.player_id and c.situation = st.situation
