with appearances as (
    select home_team_id as team_id, home_team_abbrev as abbrev, home_team_name as team_name, game_date
    from {{ ref('stg_games') }}
    where game_type in (2, 3)

    union all

    select away_team_id, away_team_abbrev, away_team_name, game_date
    from {{ ref('stg_games') }}
    where game_type in (2, 3)
),

cities as (
    -- the schedule only has nicknames ("Maple Leafs"); play-by-play has the city too
    select distinct on (team_id) team_id, city
    from (
        select {{ franchise_team_id("(payload->'homeTeam'->>'id')::int") }} as team_id, payload->'homeTeam'->'placeName'->>'default' as city, game_id
        from {{ ref('base_play_by_play') }}
        union all
        select {{ franchise_team_id("(payload->'awayTeam'->>'id')::int") }}, payload->'awayTeam'->'placeName'->>'default', game_id
        from {{ ref('base_play_by_play') }}
    ) t
    where city is not null
    order by team_id, game_id desc
),

latest as (
    select
        *,
        row_number() over (partition by team_id order by game_date desc) as rn
    from appearances
)

select
    l.team_id,
    l.abbrev,
    l.team_name,
    c.city,
    -- "Toronto Maple Leafs", but not "Utah Utah Hockey Club"
    case
        when c.city is null or l.team_name ilike c.city || '%' then l.team_name
        else c.city || ' ' || l.team_name
    end                                     as full_name
from latest l
left join cities c on c.team_id = l.team_id
where l.rn = 1
