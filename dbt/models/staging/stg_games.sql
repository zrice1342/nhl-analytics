with latest_fetch as (
    select
        payload,
        fetched_at,
        row_number() over (partition by score_date order by fetched_at desc) as rn
    from {{ source('raw', 'score') }}
),

games as (
    select
        g.game,
        l.fetched_at,
        row_number() over (partition by g.game->>'id' order by l.fetched_at desc) as rn
    from latest_fetch l
    cross join lateral jsonb_array_elements(l.payload->'games') as g(game)
    where l.rn = 1
)

select
    (game->>'id')::bigint                         as game_id,
    (game->>'season')::int                        as season,
    (game->>'gameType')::smallint                 as game_type,
    (game->>'gameDate')::date                     as game_date,
    (game->>'startTimeUTC')::timestamptz          as start_time_utc,
    game->'venue'->>'default'                     as venue,
    game->>'gameState'                            as game_state,
    (game->'homeTeam'->>'id')::int                as home_team_id,
    (game->'awayTeam'->>'id')::int                as away_team_id,
    game->'homeTeam'->>'abbrev'                   as home_team_abbrev,
    game->'awayTeam'->>'abbrev'                   as away_team_abbrev,
    game->'homeTeam'->'name'->>'default'          as home_team_name,
    game->'awayTeam'->'name'->>'default'          as away_team_name,
    (game->'homeTeam'->>'score')::smallint        as home_score,
    (game->'awayTeam'->>'score')::smallint        as away_score,
    (game->'homeTeam'->>'sog')::smallint          as home_sog,
    (game->'awayTeam'->>'sog')::smallint          as away_sog,
    game->'gameOutcome'->>'lastPeriodType'        as last_period_type,
    fetched_at
from games
where rn = 1
