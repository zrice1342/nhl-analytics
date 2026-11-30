with skaters as (
    select
        t.game_id,
        t.is_home,
        t.team_id,
        p.player
    from {{ ref('base_boxscore_team_sides') }} t
    cross join lateral jsonb_array_elements((t.players->'forwards') || (t.players->'defense')) as p(player)
)

select
    game_id,
    (player->>'playerId')::int                    as player_id,
    team_id,
    is_home,
    player->'name'->>'default'                    as player_name,
    (player->>'sweaterNumber')::smallint          as sweater_number,
    player->>'position'                           as position,
    (player->>'goals')::smallint                  as goals,
    (player->>'assists')::smallint                as assists,
    (player->>'points')::smallint                 as points,
    (player->>'plusMinus')::smallint              as plus_minus,
    (player->>'pim')::smallint                    as pim,
    (player->>'sog')::smallint                    as shots_on_goal,
    (player->>'hits')::smallint                   as hits,
    (player->>'blockedShots')::smallint           as blocked_shots,
    (player->>'giveaways')::smallint              as giveaways,
    (player->>'takeaways')::smallint              as takeaways,
    (player->>'powerPlayGoals')::smallint         as power_play_goals,
    (player->>'shifts')::smallint                 as shifts,
    split_part(player->>'toi', ':', 1)::int * 60
        + split_part(player->>'toi', ':', 2)::int as toi_seconds,
    (player->>'faceoffWinningPctg')::numeric      as faceoff_win_pct
from skaters
