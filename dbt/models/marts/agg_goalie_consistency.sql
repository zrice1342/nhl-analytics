{{ config(materialized='view') }}
-- Goalie consistency per season, from his starts only (a relief appearance is a partial
-- game). Two questions:
--
-- Volatility: do his goals against swing more from game to game than the shots allow?
--   Each unblocked shot goes in with probability xG, so even a perfectly steady goalie
--   has random nights. Scaled by his own season level k = goals / xG (his talent), a
--   game's goals against has expected value k*xGA and variance sum(k*xg*(1 - k*xg)).
--   volatility = sum of squared misses / sum of those variances (a Pearson dispersion
--   ratio): ~1 = as steady as the shots allow, above 1 = more boom-or-bust than chance.
--
-- Streakiness: are his good starts (GSAx > 0) bunched together? The same runs test as
--   skater scoring (macros/runs_test.sql).
-- A view: only agg_goalie_season reads it.
with starts as (
    select game_id, player_id, season, game_type, game_date
    from {{ ref('fct_goalie_game_stats') }}
    where is_starter and played
),

shots as (
    -- unblocked shots with him in net, as in fct_goalie_game_xg
    select game_id, goalie_in_net_id as player_id, is_goal::int as goal, xg
    from {{ ref('fct_shots_xg') }}
    where goalie_in_net_id is not null and is_fenwick
),

start_shots as (
    select st.player_id, st.season, st.game_type, st.game_id, st.game_date, s.goal, s.xg
    from starts st
    join shots s on s.game_id = st.game_id and s.player_id = st.player_id
),

talent as (
    -- his season level: 0.9 = allowed 10% fewer goals than the shots' xG
    select player_id, season, game_type, sum(goal)::float / nullif(sum(xg), 0) as k
    from start_shots
    group by 1, 2, 3
),

per_start as (
    select
        ss.player_id, ss.season, ss.game_type, ss.game_id, ss.game_date,
        sum(ss.goal)                                        as ga,
        sum(ss.xg)                                          as xga,
        sum(t.k * ss.xg)                                    as expected_ga,
        sum(t.k * ss.xg * (1 - least(t.k * ss.xg, 1)))      as chance_variance
    from start_shots ss
    join talent t using (player_id, season, game_type)
    group by 1, 2, 3, 4, 5
),

flagged as (
    select
        *,
        xga - ga > 0                                        as good_start,
        row_number() over (partition by player_id, season, game_type order by game_date, game_id)
                                                            as game_num
    from per_start
),

runs as (
    select player_id, season, game_type, count(distinct run_id) as runs
    from (
        select *, game_num - row_number() over (
            partition by player_id, season, game_type, good_start order by game_num
        ) as run_id_raw
        from flagged
    ) r
    -- a run is identified by (result, game_num - rank within that result)
    cross join lateral (select good_start::text || ':' || run_id_raw as run_id) id
    group by 1, 2, 3
)

select
    f.player_id,
    f.season,
    f.game_type,
    count(*)                                                as starts_with_shots,
    -- typical swing: standard deviation of GSAx from start to start, in goals
    stddev_samp(f.xga - f.ga)::float                        as gsax_per_start_sd,
    case when count(*) >= 10 then
        (sum((f.ga - f.expected_ga) ^ 2) / nullif(sum(f.chance_variance), 0))::float
    end                                                     as volatility,
    count(*) filter (where f.good_start)                    as good_starts,
    ({{ runs_test(
        'count(*) filter (where f.good_start)',
        'count(*) filter (where not f.good_start)',
        'max(r.runs)'
    ) }})::float                                            as gsax_streakiness
from flagged f
join runs r using (player_id, season, game_type)
group by 1, 2, 3
