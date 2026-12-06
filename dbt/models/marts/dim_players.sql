with appearances as (
    select s.player_id, s.player_name, s.position, s.sweater_number, s.team_id, tg.game_date
    from {{ ref('stg_skater_game_stats') }} s
    join {{ ref('fct_team_game_stats') }} tg
        on tg.game_id = s.game_id and tg.team_id = s.team_id

    union all

    select g.player_id, g.player_name, 'G', g.sweater_number, g.team_id, tg.game_date
    from {{ ref('stg_goalie_game_stats') }} g
    join {{ ref('fct_team_game_stats') }} tg
        on tg.game_id = g.game_id and tg.team_id = g.team_id
),

roster_names as (
    -- full names: the boxscore only has "C. McDavid"; play-by-play rosters have
    -- "Connor" / "McDavid" (default = unaccented spelling) and a headshot. Latest game wins.
    select distinct on (player_id)
        (r.spot->>'playerId')::int                  as player_id,
        r.spot->'firstName'->>'default'             as first_name,
        r.spot->'lastName'->>'default'              as last_name,
        -- NHL.com's photo URL for his latest season and team
        r.spot->>'headshot'                         as headshot_url
    from {{ ref('base_play_by_play') }} b
    cross join lateral jsonb_array_elements(b.payload->'rosterSpots') as r(spot)
    order by player_id, b.game_id desc
),

ranked as (
    select
        *,
        row_number() over (partition by player_id order by game_date desc) as rn,
        min(game_date) over (partition by player_id)                       as first_game_date,
        max(game_date) over (partition by player_id)                       as last_game_date
    from appearances
)

select
    r.player_id,
    r.player_name,
    n.first_name,
    n.last_name,
    -- falls back to the short name if a player is somehow missing from every roster
    coalesce(n.first_name || ' ' || n.last_name, r.player_name) as full_name,
    r.position,
    r.position = 'G'        as is_goalie,
    r.sweater_number,
    n.headshot_url,
    r.team_id               as current_team_id,
    r.first_game_date,
    r.last_game_date
from ranked r
left join roster_names n on n.player_id = r.player_id
where r.rn = 1
