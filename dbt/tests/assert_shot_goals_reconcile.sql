-- Goals in play-by-play must match goals in the team fact (excl. shootout)
with pbp as (
    select game_id, shooting_team_id as team_id, count(*) as goals
    from {{ ref('fct_shots') }}
    where is_goal
    group by 1, 2
)

select t.game_id, t.team_id, t.goals_for - t.shootout_goals as expected, coalesce(p.goals, 0) as pbp_goals
from {{ ref('fct_team_game_stats') }} t
left join pbp p on p.game_id = t.game_id and p.team_id = t.team_id
where t.goals_for - t.shootout_goals <> coalesce(p.goals, 0)
