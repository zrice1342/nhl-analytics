with latest_fetch as (
    select
        game_id,
        payload,
        row_number() over (partition by game_id order by fetched_at desc) as rn
    from {{ source('raw', 'boxscore') }}
)

select
    l.game_id,
    s.is_home,
    s.team_id,
    s.players
from latest_fetch l
cross join lateral (
    values
        (true,  {{ franchise_team_id("(l.payload->'homeTeam'->>'id')::int") }}, l.payload->'playerByGameStats'->'homeTeam'),
        (false, {{ franchise_team_id("(l.payload->'awayTeam'->>'id')::int") }}, l.payload->'playerByGameStats'->'awayTeam')
) as s(is_home, team_id, players)
where l.rn = 1
