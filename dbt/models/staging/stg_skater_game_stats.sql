with latest_fetch as (
    select
        game_id,
        payload,
        row_number() over (partition by game_id order by fetched_at desc) as rn
    from {{ source('raw', 'boxscore') }}
),

team_sides as (
    select
        l.game_id,
        s.is_home,
        s.team_id,
        s.players
    from latest_fetch l
    cross join lateral (
        values
            (true,  (l.payload->'homeTeam'->>'id')::int, l.payload->'playerByGameStats'->'homeTeam'),
            (false, (l.payload->'awayTeam'->>'id')::int, l.payload->'playerByGameStats'->'awayTeam')
    ) as s(is_home, team_id, players)
    where l.rn = 1
),

skaters as (
    select
        t.game_id,
        t.is_home,
        t.team_id,
        p.player
    from team_sides t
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
