with box as (
    select
        s.player_id,
        s.season,
        s.game_type,
        count(*)                                        as gp,
        string_agg(distinct t.abbrev, '/' order by t.abbrev) as teams,
        sum(s.goals)                                    as goals,
        sum(s.assists)                                  as assists,
        sum(s.points)                                   as points,
        sum(s.primary_assists)                          as primary_assists,
        sum(s.pp_points)                                as pp_points,
        sum(s.shots_on_goal)                            as shots_on_goal,
        sum(s.toi_seconds)                              as toi_seconds
    from {{ ref('fct_skater_game_stats') }} s
    join {{ ref('dim_teams') }} t on t.team_id = s.team_id
    group by 1, 2, 3
),

on_ice as (
    select
        player_id,
        season,
        game_type,
        sum(cf_5v5)             as cf,
        sum(ca_5v5)             as ca,
        sum(xgf_5v5)            as xgf,
        sum(xga_5v5)            as xga,
        sum(team_cf_5v5)        as team_cf,
        sum(team_ca_5v5)        as team_ca,
        sum(team_xgf_5v5)       as team_xgf,
        sum(team_xga_5v5)       as team_xga,
        sum(toi_5v5_seconds)    as toi_5v5_seconds
    from {{ ref('fct_skater_game_on_ice') }}
    group by 1, 2, 3
),

individual as (
    select
        shooter_player_id                   as player_id,
        season,
        game_type,
        count(*) filter (where is_fenwick)  as individual_fenwick,
        coalesce(sum(xg), 0)                as ixg
    from {{ ref('fct_shots_xg') }}
    group by 1, 2, 3
)

select
    b.player_id,
    b.season,
    b.game_type,
    p.player_name,
    p.position,
    p.position <> 'D'                                                   as is_forward,
    b.teams,
    b.gp,

    -- counting stats (all situations)
    b.goals,
    b.assists,
    b.points,
    b.primary_assists,
    b.pp_points,
    b.shots_on_goal,
    b.toi_seconds,
    coalesce(i.individual_fenwick, 0)                                   as individual_fenwick,
    coalesce(i.ixg, 0)                                                  as ixg,

    -- 5v5 on-ice counts
    o.cf                                                                as cf_5v5,
    o.ca                                                                as ca_5v5,
    o.xgf                                                               as xgf_5v5,
    o.xga                                                               as xga_5v5,
    o.toi_5v5_seconds,

    -- ratios: computed from season sums; never aggregate these further
    (b.points::float / b.gp)                                            as points_per_game,
    (b.goals::float / nullif(b.shots_on_goal, 0))                       as shooting_pct,
    (b.goals - coalesce(i.ixg, 0))::float                               as goals_above_xg,
    (3600.0 * b.points / nullif(b.toi_seconds, 0))::float               as points_per60,
    (3600.0 * coalesce(i.ixg, 0) / nullif(b.toi_seconds, 0))::float     as ixg_per60,

    (o.cf::float / nullif(o.cf + o.ca, 0))                              as cf_pct_5v5,
    (o.xgf / nullif(o.xgf + o.xga, 0))::float                           as xgf_pct_5v5,
    (o.cf::float / nullif(o.cf + o.ca, 0)
        - (o.team_cf - o.cf)::float
          / nullif((o.team_cf - o.cf) + (o.team_ca - o.ca), 0))         as cf_pct_rel_5v5,
    ((o.xgf / nullif(o.xgf + o.xga, 0))
        - (o.team_xgf - o.xgf)
          / nullif((o.team_xgf - o.xgf) + (o.team_xga - o.xga), 0))::float as xgf_pct_rel_5v5,
    (3600.0 * o.cf  / nullif(o.toi_5v5_seconds, 0))::float              as cf_per60_5v5,
    (3600.0 * o.xgf / nullif(o.toi_5v5_seconds, 0))::float              as xgf_per60_5v5
from box b
join {{ ref('dim_players') }} p on p.player_id = b.player_id
left join on_ice o
    on o.player_id = b.player_id and o.season = b.season and o.game_type = b.game_type
left join individual i
    on i.player_id = b.player_id and i.season = b.season and i.game_type = b.game_type
