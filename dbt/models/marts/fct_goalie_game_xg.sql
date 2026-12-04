-- Unblocked shots each goalie faced, per game and situation (from his team's side:
-- a power-play shot against him is a penalty-kill shot). Empty-net shots have no
-- goalie in net and fall out. Goals against match the boxscore exactly for every
-- 2024-25 goalie-game; shots on goal for 99.3% (20 shots off league-wide).
with shots as (
    select
        s.game_id,
        s.goalie_in_net_id                          as player_id,
        s.defending_team_id                         as team_id,
        case s.shooter_situation
            when 'pp' then 'pk'
            when 'pk' then 'pp'
            else s.shooter_situation
        end                                         as situation,
        s.is_on_goal,
        s.is_goal,
        s.xg
    from {{ ref('fct_shots_xg') }} s
    where s.goalie_in_net_id is not null
      and s.is_fenwick
)

select
    game_id,
    player_id,
    team_id,
    situation,
    count(*)                                    as fenwick_against,
    count(*) filter (where is_on_goal)          as shots_against,
    count(*) filter (where is_goal)             as goals_against,
    coalesce(sum(xg), 0)                        as xga
from shots
group by 1, 2, 3, 4
