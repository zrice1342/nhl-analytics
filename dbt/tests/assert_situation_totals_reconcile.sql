-- Situation splits must add back up to the boxscore: the 'all' row's GP, goals and
-- points, and the 'pp' row's points vs the NHL's official power-play points
-- (exact for 2024-25 once a pulled goalie's extra attacker stopped counting).
select
    a.player_id,
    a.season,
    a.game_type,
    a.gp, b.gp          as boxscore_gp,
    a.goals, b.goals    as boxscore_goals,
    a.points, b.points  as boxscore_points,
    pp.points           as pp_points,
    b.pp_points         as official_pp_points
from {{ ref('agg_skater_season_situation') }} a
join {{ ref('agg_skater_season') }} b
    on b.player_id = a.player_id and b.season = a.season and b.game_type = a.game_type
join {{ ref('agg_skater_season_situation') }} pp
    on pp.player_id = a.player_id and pp.season = a.season and pp.game_type = a.game_type and pp.situation = 'pp'
where a.situation = 'all'
  and (a.gp <> b.gp or a.goals <> b.goals or a.points <> b.points or pp.points <> b.pp_points)
