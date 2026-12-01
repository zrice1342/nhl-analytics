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

ranked as (
    select
        *,
        row_number() over (partition by player_id order by game_date desc) as rn,
        min(game_date) over (partition by player_id)                       as first_game_date,
        max(game_date) over (partition by player_id)                       as last_game_date
    from appearances
)

select
    player_id,
    player_name,
    position,
    position = 'G'          as is_goalie,
    sweater_number,
    team_id                 as current_team_id,
    first_game_date,
    last_game_date
from ranked
where rn = 1
