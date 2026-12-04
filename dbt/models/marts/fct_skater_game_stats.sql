with skaters as (
    select * from {{ ref('stg_skater_game_stats') }}
),

team_games as (
    select game_id, team_id, opponent_team_id, game_date, season, game_type, is_home, result
    from {{ ref('fct_team_game_stats') }}
),

goal_credits as (
    select game_id, scorer_player_id as player_id, 'G' as credit, strength
    from {{ ref('stg_goals') }}
    where not is_shootout

    union all

    select game_id, primary_assist_player_id, 'A1', strength
    from {{ ref('stg_goals') }}
    where not is_shootout and primary_assist_player_id is not null

    union all

    select game_id, secondary_assist_player_id, 'A2', strength
    from {{ ref('stg_goals') }}
    where not is_shootout and secondary_assist_player_id is not null
),

credits as (
    select
        game_id,
        player_id,
        count(*) filter (where credit = 'A1')    as primary_assists,
        count(*) filter (where credit = 'A2')    as secondary_assists,
        count(*) filter (where strength = 'ev')  as ev_points,
        count(*) filter (where strength = 'pp')  as pp_points,
        count(*) filter (where strength = 'sh')  as sh_points
    from goal_credits
    group by 1, 2
)

select
    s.game_id,
    s.player_id,
    s.team_id,
    tg.opponent_team_id,
    tg.game_date,
    tg.season,
    tg.game_type,
    tg.is_home,
    tg.result                                   as team_result,
    s.position,
    s.position in ('C', 'L', 'R')               as is_forward,
    s.goals,
    s.assists,
    coalesce(c.primary_assists, 0)              as primary_assists,
    coalesce(c.secondary_assists, 0)            as secondary_assists,
    s.points,
    coalesce(c.ev_points, 0)                    as ev_points,
    coalesce(c.pp_points, 0)                    as pp_points,
    coalesce(c.sh_points, 0)                    as sh_points,
    s.power_play_goals,
    s.shots_on_goal,
    s.plus_minus,
    s.pim,
    s.hits,
    s.blocked_shots,
    s.giveaways,
    s.takeaways,
    s.shifts,
    s.toi_seconds,
    s.faceoff_win_pct
from skaters s
join team_games tg
    on tg.game_id = s.game_id and tg.team_id = s.team_id
left join credits c
    on c.game_id = s.game_id and c.player_id = s.player_id
-- dressed but never took a shift: not a game played (NHL.com doesn't count it either;
-- one case in 2024-25)
where s.toi_seconds > 0
