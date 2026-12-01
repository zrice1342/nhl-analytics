select
    game_id,
    event_id,
    xg,
    model_version,
    scored_at
from {{ source('ml', 'shot_xg') }}
