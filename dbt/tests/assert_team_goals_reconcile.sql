-- Official score = goals by skaters + goals credited to goalies + the shootout winner's extra goal
select
    game_id,
    team_id,
    goals_for,
    skater_goals,
    goalie_goals,
    shootout_goals
from {{ ref('fct_team_game_stats') }}
where goals_for <> skater_goals + goalie_goals + shootout_goals
   or goals_for <> ev_goals + pp_goals + sh_goals + shootout_goals
