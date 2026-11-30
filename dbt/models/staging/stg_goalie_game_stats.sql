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

goalies as (
    select
        t.game_id,
        t.is_home,
        t.team_id,
        p.player
    from team_sides t
    cross join lateral jsonb_array_elements(t.players->'goalies') as p(player)
)

select
    game_id,
    (player->>'playerId')::int                                      as player_id,
    team_id,
    is_home,
    player->'name'->>'default'                                      as player_name,
    (player->>'sweaterNumber')::smallint                            as sweater_number,
    (player->>'starter')::boolean                                   as is_starter,
    player->>'decision'                                             as decision,
    split_part(player->>'toi', ':', 1)::int * 60
        + split_part(player->>'toi', ':', 2)::int                   as toi_seconds,
    (player->>'shotsAgainst')::smallint                             as shots_against,
    (player->>'saves')::smallint                                    as saves,
    (player->>'goalsAgainst')::smallint                             as goals_against,
    split_part(player->>'evenStrengthShotsAgainst', '/', 2)::smallint as es_shots_against,
    split_part(player->>'evenStrengthShotsAgainst', '/', 1)::smallint as es_saves,
    (player->>'evenStrengthGoalsAgainst')::smallint                 as es_goals_against,
    split_part(player->>'powerPlayShotsAgainst', '/', 2)::smallint  as pp_shots_against,
    split_part(player->>'powerPlayShotsAgainst', '/', 1)::smallint  as pp_saves,
    (player->>'powerPlayGoalsAgainst')::smallint                    as pp_goals_against,
    split_part(player->>'shorthandedShotsAgainst', '/', 2)::smallint as sh_shots_against,
    split_part(player->>'shorthandedShotsAgainst', '/', 1)::smallint as sh_saves,
    (player->>'shorthandedGoalsAgainst')::smallint                  as sh_goals_against,
    (player->>'pim')::smallint                                      as pim
from goalies
