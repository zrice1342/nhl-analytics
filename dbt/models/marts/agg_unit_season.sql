-- Season totals per line (3 forwards) and defence pair at 5v5. Units with under a
-- minute together all season are dropped: they are line-change fragments, not lines.
with units as (
    select
        team_id,
        season,
        game_type,
        unit_type,
        unit_key,
        player_ids,
        count(*) filter (where toi_5v5_seconds > 0)     as gp,
        sum(toi_5v5_seconds)                            as toi_5v5_seconds,
        sum(cf_5v5)                                     as cf_5v5,
        sum(ca_5v5)                                     as ca_5v5,
        sum(gf_5v5)                                     as gf_5v5,
        sum(ga_5v5)                                     as ga_5v5,
        sum(xgf_5v5)                                    as xgf_5v5,
        sum(xga_5v5)                                    as xga_5v5
    from {{ ref('fct_unit_game_5v5') }}
    group by 1, 2, 3, 4, 5, 6
    having sum(toi_5v5_seconds) >= 60
),

players as (
    -- display order: LW, C, RW for lines; then name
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
    t.abbrev                                                        as team_abbrev,
    u.unit_type,
    u.unit_key,
    u.player_ids,
    p.players,
    u.gp,
    u.toi_5v5_seconds,
    u.cf_5v5,
    u.ca_5v5,
    u.gf_5v5,
    u.ga_5v5,
    u.xgf_5v5,
    u.xga_5v5,
    (u.cf_5v5::float / nullif(u.cf_5v5 + u.ca_5v5, 0))              as cf_pct_5v5,
    (u.xgf_5v5 / nullif(u.xgf_5v5 + u.xga_5v5, 0))::float           as xgf_pct_5v5,
    (u.gf_5v5::float / nullif(u.gf_5v5 + u.ga_5v5, 0))              as gf_pct_5v5,
    (3600.0 * u.xgf_5v5 / nullif(u.toi_5v5_seconds, 0))::float      as xgf_per60_5v5,
    (3600.0 * u.xga_5v5 / nullif(u.toi_5v5_seconds, 0))::float      as xga_per60_5v5
from units u
join players p
    on  p.team_id = u.team_id and p.season = u.season and p.game_type = u.game_type
    and p.unit_type = u.unit_type and p.unit_key = u.unit_key
join {{ ref('dim_teams') }} t on t.team_id = u.team_id
