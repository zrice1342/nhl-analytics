with appearances as (
    select home_team_id as team_id, home_team_abbrev as abbrev, home_team_name as team_name, game_date
    from {{ ref('stg_games') }}
    where game_type in (2, 3)

    union all

    select away_team_id, away_team_abbrev, away_team_name, game_date
    from {{ ref('stg_games') }}
    where game_type in (2, 3)
),

latest as (
    select
        *,
        row_number() over (partition by team_id order by game_date desc) as rn
    from appearances
)

select team_id, abbrev, team_name
from latest
where rn = 1
