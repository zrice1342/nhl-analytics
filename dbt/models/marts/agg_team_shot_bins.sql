-- 5v5 unblocked shots per team-season in a 5 ft grid over the offensive zone,
-- for (the team shooting) and against (opponents shooting at it). Coordinates are
-- already normalised to the shooter attacking toward x = 89, so both maps share
-- one rink. The league baseline is the sum of "for" over all teams; rates use
-- agg_team_season.toi_5v5_seconds. Smoothing and per-60 rates happen in the client.
with shots as (
    select
        season,
        game_type,
        shooting_team_id,
        defending_team_id,
        (floor(x_norm / 5.0) * 5)::int     as x_bin,
        (floor(y_norm / 5.0) * 5)::int     as y_bin
    from {{ ref('fct_shots_xg') }}
    where is_5v5
      and is_fenwick
      and x_norm >= 25                      -- offensive zone (blue line at x = 25)
),

sides as (
    select season, game_type, shooting_team_id as team_id, x_bin, y_bin, true as is_for from shots
    union all
    select season, game_type, defending_team_id, x_bin, y_bin, false from shots
)

select
    team_id,
    season,
    game_type,
    x_bin,
    y_bin,
    count(*) filter (where is_for)          as shots_for,
    count(*) filter (where not is_for)      as shots_against
from sides
group by 1, 2, 3, 4, 5
