with latest_fetch as (
    select
        payload,
        fetched_at,
        row_number() over (partition by score_date order by fetched_at desc) as rn
    from {{ source('raw', 'score') }}
),

games as (
    select
        (g.game->>'id')::bigint as game_id,
        g.game,
        l.fetched_at,
        row_number() over (partition by g.game->>'id' order by l.fetched_at desc) as rn
    from latest_fetch l
    cross join lateral jsonb_array_elements(l.payload->'games') as g(game)
    where l.rn = 1
)

select game_id, game, fetched_at
from games
where rn = 1
