{{ config(severity='error', warn_if='>0', error_if='>700') }}

-- Skaters placed on ice must match situation_code skater counts.
-- ~220 known mismatches in 2024-25 (about 0.15% of shots; 1-second clock resolution
-- at line changes) tolerated.
with counts as (
    select
        game_id,
        event_id,
        count(*) filter (where is_shooting_team     and not is_goalie) as shooting_skaters_on_ice,
        count(*) filter (where not is_shooting_team and not is_goalie) as defending_skaters_on_ice
    from {{ ref('fct_shot_on_ice') }}
    group by 1, 2
)

select
    s.game_id,
    s.event_id,
    s.shooter_skaters,
    c.shooting_skaters_on_ice,
    s.defender_skaters,
    c.defending_skaters_on_ice
from {{ ref('fct_shots') }} s
join {{ ref('dim_games') }} g
    on g.game_id = s.game_id
left join counts c
    on c.game_id = s.game_id and c.event_id = s.event_id
where g.has_shift_data
  and (
        coalesce(c.shooting_skaters_on_ice, 0)  <> s.shooter_skaters
     or coalesce(c.defending_skaters_on_ice, 0) <> s.defender_skaters
  )
