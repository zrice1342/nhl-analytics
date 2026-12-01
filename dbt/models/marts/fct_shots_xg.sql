with empty_net_rate as (
    -- the model excludes empty-net shots; use their observed conversion rate
    select avg(is_goal::int)::double precision as rate
    from {{ ref('fct_shots') }}
    where is_fenwick and strength_state = 'empty_net'
)

select
    s.*,
    case
        when s.is_blocked                      then null
        when s.strength_state = 'empty_net'    then en.rate
        else x.xg
    end                 as xg,
    x.model_version
from {{ ref('fct_shots') }} s
left join {{ ref('stg_shot_xg') }} x
    on x.game_id = s.game_id and x.event_id = s.event_id
cross join empty_net_rate en
