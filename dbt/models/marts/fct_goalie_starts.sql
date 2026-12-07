-- One row per goalie start: his GSAx that game and whether it was a quality start or a
-- really bad one. Feeds the season counts in agg_goalie_season and the start-by-start
-- strip on the goalie share card.
--   Quality start (NHL.com definition): save % at or above the league average that season
--   and game type. Matches NHL.com for all 103 goalies in 2024-25. Vollman's original
--   definition also counts .885 on 20 or fewer shots; NHL.com drops that rule.
--   Really bad start: under .850.
with league_sv as (
    select season, game_type, sum(saves)::float / nullif(sum(shots_against), 0) as save_pct
    from {{ ref('fct_goalie_game_stats') }}
    where played
    group by 1, 2
),

game_xg as (
    select game_id, player_id, sum(xga) as xga, sum(goals_against) as goals_against
    from {{ ref('fct_goalie_game_xg') }}
    group by 1, 2
)

select
    g.game_id,
    g.player_id,
    g.team_id,
    g.game_date,
    g.season,
    g.game_type,
    g.shots_against,
    g.saves,
    (coalesce(x.xga, 0) - coalesce(x.goals_against, 0))::float                 as gsax,
    coalesce(g.saves::float / nullif(g.shots_against, 0) >= l.save_pct, false) as is_quality_start,
    coalesce(g.saves::float / nullif(g.shots_against, 0) < 0.850, false)       as is_really_bad_start
from {{ ref('fct_goalie_game_stats') }} g
join league_sv l on l.season = g.season and l.game_type = g.game_type
left join game_xg x on x.game_id = g.game_id and x.player_id = g.player_id
where g.is_starter
