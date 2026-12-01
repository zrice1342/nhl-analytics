-- Boxscore goals/assists must match credits from goal events
with event_goals as (
    select game_id, scorer_player_id as player_id, count(*) as goals
    from {{ ref('stg_goals') }}
    where not is_shootout
    group by 1, 2
)

select
    f.game_id,
    f.player_id,
    f.goals,
    coalesce(e.goals, 0) as event_goals,
    f.assists,
    f.primary_assists,
    f.secondary_assists
from {{ ref('fct_skater_game_stats') }} f
left join event_goals e
    on e.game_id = f.game_id and e.player_id = f.player_id
where f.goals <> coalesce(e.goals, 0)
   or f.assists <> f.primary_assists + f.secondary_assists
