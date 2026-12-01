with goalies as (
    select * from {{ ref('stg_goalie_game_stats') }}
),

team_games as (
    select game_id, team_id, opponent_team_id, game_date, season, game_type, is_home, result
    from {{ ref('fct_team_game_stats') }}
),

goal_credits as (
    select game_id, scorer_player_id as player_id, 1 as goals, 0 as assists
    from {{ ref('stg_goals') }}
    where not is_shootout

    union all

    select game_id, primary_assist_player_id, 0, 1
    from {{ ref('stg_goals') }}
    where not is_shootout and primary_assist_player_id is not null

    union all

    select game_id, secondary_assist_player_id, 0, 1
    from {{ ref('stg_goals') }}
    where not is_shootout and secondary_assist_player_id is not null
),

credits as (
    select game_id, player_id, sum(goals) as goals, sum(assists) as assists
    from goal_credits
    group by 1, 2
)

select
    g.game_id,
    g.player_id,
    g.team_id,
    tg.opponent_team_id,
    tg.game_date,
    tg.season,
    tg.game_type,
    tg.is_home,
    tg.result                                       as team_result,
    g.is_starter,
    g.toi_seconds > 0                               as played,
    g.decision,
    g.toi_seconds,
    g.shots_against,
    g.saves,
    g.goals_against,
    g.saves::numeric / nullif(g.shots_against, 0)   as save_pct,
    g.es_shots_against,
    g.es_saves,
    g.es_goals_against,
    g.pp_shots_against,
    g.pp_saves,
    g.pp_goals_against,
    g.sh_shots_against,
    g.sh_saves,
    g.sh_goals_against,
    coalesce(c.goals, 0)                            as goals,
    coalesce(c.assists, 0)                          as assists,
    g.pim
from goalies g
join team_games tg
    on tg.game_id = g.game_id and tg.team_id = g.team_id
left join credits c
    on c.game_id = g.game_id and c.player_id = g.player_id
