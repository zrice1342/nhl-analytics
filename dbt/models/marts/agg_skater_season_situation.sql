-- Season stats per skater by situation (5v5 / pp / pk / other), plus an 'all' row.
-- Counting stats include every game. Per-60 rates use only games with NHL shift
-- data (numerator and denominator from the same games), so a 57-game gap in TOI
-- can't inflate them.
select
    s.player_id,
    s.season,
    s.game_type,
    coalesce(s.situation, 'all')                                                as situation,
    -- 'all' counts every game played; a situation counts games where he had time or points in it
    case
        when grouping(s.situation) = 1 then count(distinct s.game_id)
        else count(distinct s.game_id) filter (where s.toi_seconds > 0 or s.points > 0)
    end                                                                         as gp,
    sum(s.goals)                                                                as goals,
    sum(s.primary_assists)                                                      as primary_assists,
    sum(s.secondary_assists)                                                    as secondary_assists,
    sum(s.points)                                                               as points,
    sum(s.individual_fenwick)                                                   as individual_fenwick,
    sum(s.ixg)::float                                                           as ixg,
    coalesce(sum(s.toi_seconds), 0)                                             as toi_seconds,
    sum(s.cf)                                                                   as cf,
    sum(s.ca)                                                                   as ca,
    sum(s.gf)                                                                   as gf,
    sum(s.ga)                                                                   as ga,
    sum(s.xgf)::float                                                           as xgf,
    sum(s.xga)::float                                                           as xga,

    (3600.0 * sum(s.points) filter (where s.has_shift_data) / nullif(sum(s.toi_seconds), 0))::float          as points_per60,
    (3600.0 * sum(s.goals) filter (where s.has_shift_data) / nullif(sum(s.toi_seconds), 0))::float           as goals_per60,
    (3600.0 * sum(s.primary_assists) filter (where s.has_shift_data) / nullif(sum(s.toi_seconds), 0))::float as primary_assists_per60,
    (3600.0 * sum(s.ixg) filter (where s.has_shift_data) / nullif(sum(s.toi_seconds), 0))::float             as ixg_per60,
    (3600.0 * sum(s.xgf) / nullif(sum(s.toi_seconds), 0))::float                                             as xgf_per60,
    (3600.0 * sum(s.xga) / nullif(sum(s.toi_seconds), 0))::float                                             as xga_per60,
    (3600.0 * sum(s.ca) / nullif(sum(s.toi_seconds), 0))::float                                              as ca_per60,
    (sum(s.cf)::float / nullif(sum(s.cf) + sum(s.ca), 0))                                                    as cf_pct,
    (sum(s.xgf) / nullif(sum(s.xgf) + sum(s.xga), 0))::float                                                 as xgf_pct
from {{ ref('fct_skater_game_situation') }} s
group by grouping sets (
    (s.player_id, s.season, s.game_type, s.situation),
    (s.player_id, s.season, s.game_type)
)
