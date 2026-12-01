with ranked as (
    select
        game_id,
        payload,
        fetched_at,
        row_number() over (partition by game_id order by fetched_at desc) as rn
    from {{ source('raw', 'play_by_play') }}
)

select game_id, payload, fetched_at
from ranked
where rn = 1
