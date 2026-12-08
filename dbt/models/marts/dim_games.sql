with games_with_shifts as (
    select distinct game_id from {{ ref('stg_shifts') }}
)

select
    g.game_id,
    g.season,
    g.game_type,
    g.game_date,
    g.start_time_utc,
    g.venue,
    g.home_team_id,
    g.home_team_abbrev,
    g.away_team_id,
    g.away_team_abbrev,
    g.home_score,
    g.away_score,
    g.last_period_type,
    gs.game_id is not null                              as has_shift_data
from {{ ref('stg_games') }} g
left join games_with_shifts gs
    on gs.game_id = g.game_id
where g.game_type in (2, 3)
  and g.game_state in ('FINAL', 'OFF')  -- FINAL: up ~5 min after the horn; corrections arrive by re-fetch
