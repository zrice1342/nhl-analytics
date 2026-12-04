-- Goals against from play-by-play (goalie in net) must equal the boxscore for every
-- goalie-game: GSAx subtracts these goals, so any drift would silently bias it.
with pbp as (
    select game_id, player_id, sum(goals_against) as goals_against
    from {{ ref('fct_goalie_game_xg') }}
    group by 1, 2
)

select b.game_id, b.player_id, b.goals_against, p.goals_against as pbp_goals_against
from {{ ref('fct_goalie_game_stats') }} b
left join pbp p on p.game_id = b.game_id and p.player_id = b.player_id
where b.played
  and b.goals_against <> coalesce(p.goals_against, 0)
