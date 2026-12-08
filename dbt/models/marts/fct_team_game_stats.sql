with games as (
    select *
    from {{ ref('stg_games') }}
    where game_type in (2, 3)
      and game_state in ('FINAL', 'OFF')  -- FINAL: up ~5 min after the horn; corrections arrive by re-fetch
),

team_games as (
    select
        game_id, game_date, season, game_type, last_period_type,
        home_team_id as team_id,
        away_team_id as opponent_team_id,
        true         as is_home,
        home_score   as goals_for,
        away_score   as goals_against,
        home_sog     as shots_for,
        away_sog     as shots_against
    from games

    union all

    select
        game_id, game_date, season, game_type, last_period_type,
        away_team_id,
        home_team_id,
        false,
        away_score,
        home_score,
        away_sog,
        home_sog
    from games
),

skater_totals as (
    select
        game_id,
        team_id,
        sum(goals)         as skater_goals,
        sum(hits)          as hits,
        sum(blocked_shots) as blocked_shots,
        sum(giveaways)     as giveaways,
        sum(takeaways)     as takeaways,
        sum(pim)           as skater_pim
    from {{ ref('stg_skater_game_stats') }}
    group by 1, 2
),

goalie_totals as (
    select
        game_id,
        team_id,
        sum(saves) as saves,
        sum(pim)   as goalie_pim
    from {{ ref('stg_goalie_game_stats') }}
    group by 1, 2
),

goal_events as (
    select
        g.game_id,
        g.team_id,
        count(*) filter (where not g.is_shootout and g.strength = 'ev') as ev_goals,
        count(*) filter (where not g.is_shootout and g.strength = 'pp') as pp_goals,
        count(*) filter (where not g.is_shootout and g.strength = 'sh') as sh_goals,
        count(*) filter (where not g.is_shootout and g.is_empty_net)    as empty_net_goals,
        count(*) filter (where not g.is_shootout and gk.player_id is not null) as goalie_goals,
        count(*) filter (where g.is_shootout)                            as shootout_goals
    from {{ ref('stg_goals') }} g
    left join {{ ref('stg_goalie_game_stats') }} gk
        on gk.game_id = g.game_id
       and gk.player_id = g.scorer_player_id
    group by 1, 2
)

select
    tg.game_id,
    tg.game_date,
    tg.season,
    tg.game_type,
    tg.team_id,
    tg.opponent_team_id,
    tg.is_home,
    -- the overtime-loss point is a regular-season rule: in the playoffs an overtime
    -- loss is just a loss (NHL.com playoff standings: L, no OTL, 2 points per win)
    case
        when tg.goals_for > tg.goals_against then 'W'
        when tg.game_type = 2 and tg.last_period_type in ('OT', 'SO') then 'OTL'
        else 'L'
    end                                         as result,
    case
        when tg.goals_for > tg.goals_against then 2
        when tg.game_type = 2 and tg.last_period_type in ('OT', 'SO') then 1
        else 0
    end                                         as standings_points,
    tg.last_period_type,
    tg.goals_for,
    tg.goals_against,
    tg.shots_for,
    tg.shots_against,
    coalesce(ge.ev_goals, 0)                    as ev_goals,
    coalesce(ge.pp_goals, 0)                    as pp_goals,
    coalesce(ge.sh_goals, 0)                    as sh_goals,
    coalesce(ge.empty_net_goals, 0)             as empty_net_goals,
    coalesce(ge.shootout_goals, 0)              as shootout_goals,
    coalesce(ge.goalie_goals, 0)                as goalie_goals,
    st.skater_goals,
    st.hits,
    st.blocked_shots,
    st.giveaways,
    st.takeaways,
    st.skater_pim + gt.goalie_pim               as pim,
    gt.saves
from team_games tg
join skater_totals st
    on st.game_id = tg.game_id and st.team_id = tg.team_id
join goalie_totals gt
    on gt.game_id = tg.game_id and gt.team_id = tg.team_id
left join goal_events ge
    on ge.game_id = tg.game_id and ge.team_id = tg.team_id
