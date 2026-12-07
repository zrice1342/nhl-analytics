-- One row per skater-game-state for the scoring breakdown: 5v5, pp, and 'other' (penalty
-- kill, 4v4, 3v3, extra attacker). Built so that, per state,
--     points = (toi / 60) * xgf_per60 * (gf / xgf) * (points / gf)
-- holds exactly:
--   * empty-net goals are left out of every column but en_points (they get their own bar);
--   * a player credited with a point was on the ice for that goal, even when the shift
--     data misses him (~1.6% of credits), so points <= gf and IPP never passes 1.
-- The state of a goal or shot is the shooting team's situation; TOI is from his team's
-- side, so a penalty kill lands in 'other' either way. Games without NHL shift data keep
-- their scoring but have null TOI (the breakdown uses only games with shift data).
with shots as (
    select
        game_id,
        event_id,
        period,
        period_seconds,
        shooting_team_id,
        shooter_player_id,
        is_goal,
        is_fenwick,
        coalesce(xg, 0)                                 as xg,
        strength_state = 'empty_net'                    as is_empty_net,
        case shooter_situation
            when '5v5' then '5v5'
            when 'pp'  then 'pp'
            else 'other'
        end                                             as state
    from {{ ref('fct_shots_xg') }}
),

goals as (
    -- official goals with their shot event (every non-shootout goal matches one)
    select
        g.game_id,
        s.event_id,
        s.state,
        g.is_empty_net,
        g.scorer_player_id,
        g.primary_assist_player_id,
        g.secondary_assist_player_id
    from {{ ref('stg_goals') }} g
    join shots s
        on  s.game_id = g.game_id
        and s.is_goal
        and s.period = g.period
        and s.period_seconds = g.period_seconds
        and s.shooter_player_id = g.scorer_player_id
    where not g.is_shootout
),

credits as (
    select game_id, event_id, scorer_player_id as player_id, 'G' as credit from goals
    union all
    select game_id, event_id, primary_assist_player_id, 'A1' from goals
    where primary_assist_player_id is not null
    union all
    select game_id, event_id, secondary_assist_player_id, 'A2' from goals
    where secondary_assist_player_id is not null
),

on_ice as (
    -- skaters on the ice per the shift data, plus anyone credited on a goal
    select game_id, event_id, player_id, is_shooting_team
    from {{ ref('fct_shot_on_ice') }}
    where not is_goalie

    union

    select c.game_id, c.event_id, c.player_id, true
    from credits c
),

on_ice_totals as (
    select
        o.game_id,
        o.player_id,
        s.state,
        count(*) filter (where o.is_shooting_team and s.is_goal)          as onice_gf,
        coalesce(sum(s.xg) filter (where o.is_shooting_team), 0)          as onice_xgf,
        count(*) filter (where not o.is_shooting_team and s.is_goal)      as onice_ga,
        coalesce(sum(s.xg) filter (where not o.is_shooting_team), 0)      as onice_xga
    from on_ice o
    join shots s
        on s.game_id = o.game_id and s.event_id = o.event_id
    where not s.is_empty_net
    group by 1, 2, 3
),

individual as (
    select
        game_id,
        shooter_player_id                               as player_id,
        state,
        count(*) filter (where is_fenwick)              as iff,
        coalesce(sum(xg), 0)                            as ixg
    from shots
    where not is_empty_net
    group by 1, 2, 3
),

scoring as (
    select
        c.game_id,
        c.player_id,
        g.state,
        count(*) filter (where c.credit = 'G'  and not g.is_empty_net)    as g,
        count(*) filter (where c.credit = 'A1' and not g.is_empty_net)    as a1,
        count(*) filter (where c.credit = 'A2' and not g.is_empty_net)    as a2,
        count(*) filter (where g.is_empty_net)                            as en_points
    from credits c
    join goals g
        on g.game_id = c.game_id and g.event_id = c.event_id
    group by 1, 2, 3
),

toi as (
    -- his team's side: a penalty kill is 'other' here, like a shorthanded goal
    select
        game_id,
        player_id,
        case situation when '5v5' then '5v5' when 'pp' then 'pp' else 'other' end   as state,
        sum(toi_seconds)                                                              as toi_seconds
    from {{ ref('fct_skater_game_situation') }}
    group by 1, 2, 3
),

player_games as (
    select sk.game_id, sk.player_id, sk.team_id, sk.game_date, sk.season, sk.game_type,
           sk.is_forward, g.has_shift_data
    from {{ ref('fct_skater_game_stats') }} sk
    join {{ ref('dim_games') }} g on g.game_id = sk.game_id
),

states as (
    select unnest(array['5v5', 'pp', 'other']) as state
)

select
    pg.game_id,
    pg.player_id,
    pg.team_id,
    pg.game_date,
    pg.season,
    pg.game_type,
    pg.is_forward,
    pg.has_shift_data,
    st.state,
    t.toi_seconds,
    coalesce(sc.g, 0)                                       as g,
    coalesce(sc.a1, 0)                                      as a1,
    coalesce(sc.a2, 0)                                      as a2,
    coalesce(sc.g + sc.a1 + sc.a2, 0)                       as points,
    coalesce(sc.en_points, 0)                               as en_points,
    coalesce(i.ixg, 0)::float                               as ixg,
    coalesce(i.iff, 0)                                      as iff,
    coalesce(o.onice_gf, 0)                                 as onice_gf,
    coalesce(o.onice_xgf, 0)::float                         as onice_xgf,
    coalesce(o.onice_ga, 0)                                 as onice_ga,
    coalesce(o.onice_xga, 0)::float                         as onice_xga
from player_games pg
cross join states st
left join toi t
    on t.game_id = pg.game_id and t.player_id = pg.player_id and t.state = st.state
left join scoring sc
    on sc.game_id = pg.game_id and sc.player_id = pg.player_id and sc.state = st.state
left join individual i
    on i.game_id = pg.game_id and i.player_id = pg.player_id and i.state = st.state
left join on_ice_totals o
    on o.game_id = pg.game_id and o.player_id = pg.player_id and o.state = st.state
