-- Season totals per unit: 5v5 forward lines (F) and defence pairs (D), plus
-- power-play (PP) and penalty-kill (PK) units. Units with under a minute together
-- all season are dropped: they are line-change fragments, not real units.
with unit_games as (
    select game_id, season, game_type, team_id, unit_type, unit_key, player_ids,
           toi_5v5_seconds as toi_seconds, cf_5v5 as cf, ca_5v5 as ca, gf_5v5 as gf, ga_5v5 as ga,
           xgf_5v5 as xgf, xga_5v5 as xga
    from {{ ref('fct_unit_game_5v5') }}

    union all

    select game_id, season, game_type, team_id, unit_type, unit_key, player_ids,
           toi_seconds, cf, ca, gf, ga, xgf, xga
    from {{ ref('fct_unit_game_special') }}
),

units as (
    select
        team_id,
        season,
        game_type,
        unit_type,
        unit_key,
        player_ids,
        count(*) filter (where toi_seconds > 0)     as gp,
        sum(toi_seconds)                            as toi_seconds,
        sum(cf)                                     as cf,
        sum(ca)                                     as ca,
        sum(gf)                                     as gf,
        sum(ga)                                     as ga,
        sum(xgf)                                    as xgf,
        sum(xga)                                    as xga
    from unit_games
    group by 1, 2, 3, 4, 5, 6
    having sum(toi_seconds) >= 60
),

players as (
    -- display order: LW, C, RW, then D; then name
    select
        u.team_id, u.season, u.game_type, u.unit_type, u.unit_key,
        jsonb_agg(
            jsonb_build_object('player_id', p.player_id, 'player_name', p.player_name, 'position', p.position)
            order by case p.position when 'L' then 1 when 'C' then 2 when 'R' then 3 else 4 end, p.player_name
        ) as players
    from units u
    cross join lateral unnest(u.player_ids) as pid(player_id)
    join {{ ref('dim_players') }} p on p.player_id = pid.player_id
    group by 1, 2, 3, 4, 5
)

select
    u.team_id,
    u.season,
    u.game_type,
    t.abbrev                                                    as team_abbrev,
    u.unit_type,
    case u.unit_type when 'PP' then 'pp' when 'PK' then 'pk' else '5v5' end as situation,
    u.unit_key,
    u.player_ids,
    p.players,
    u.gp,
    u.toi_seconds,
    u.cf,
    u.ca,
    u.gf,
    u.ga,
    u.xgf,
    u.xga,
    (u.cf::float / nullif(u.cf + u.ca, 0))                      as cf_pct,
    (u.xgf / nullif(u.xgf + u.xga, 0))::float                   as xgf_pct,
    (u.gf::float / nullif(u.gf + u.ga, 0))                      as gf_pct,
    (3600.0 * u.xgf / nullif(u.toi_seconds, 0))::float          as xgf_per60,
    (3600.0 * u.xga / nullif(u.toi_seconds, 0))::float          as xga_per60,
    (3600.0 * u.gf  / nullif(u.toi_seconds, 0))::float          as gf_per60,
    (3600.0 * u.ga  / nullif(u.toi_seconds, 0))::float          as ga_per60
from units u
join players p
    on  p.team_id = u.team_id and p.season = u.season and p.game_type = u.game_type
    and p.unit_type = u.unit_type and p.unit_key = u.unit_key
join {{ ref('dim_teams') }} t on t.team_id = u.team_id
