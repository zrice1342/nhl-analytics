select
    game_id,
    season,
    game_type,
    game_date,
    start_time_utc,
    venue,
    home_team_id,
    home_team_abbrev,
    away_team_id,
    away_team_abbrev,
    home_score,
    away_score,
    last_period_type
from {{ ref('stg_games') }}
where game_type in (2, 3)
  and game_state = 'OFF'
