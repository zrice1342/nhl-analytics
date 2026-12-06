{{ config(materialized='view') }}
-- Scoring streaks per skater-season. Each game is a yes/no ("got a point", "scored").
-- A run is a stretch of the same result in a row: a point streak or a drought.
--
-- Streakiness compares his runs to chance with a runs test (macros/runs_test.sql): if his
-- games came in random order, how many runs would there be? It works from just the yes/no
-- counts, so it adjusts for his scoring rate (a 1.5 P/GP player has long point streaks
-- without being streaky). 0 = random, +2 = clearly streaky, negative = steadier than
-- chance. A view: only agg_skater_season reads it.
with games as (
    select player_id, season, game_type, game_id, game_date, points, goals
    from {{ ref('fct_skater_game_stats') }}
),

outcomes as (
    -- one row per game and stat, numbered in game order
    select
        g.player_id,
        g.season,
        g.game_type,
        o.stat,
        o.hit,
        row_number() over (
            partition by g.player_id, g.season, g.game_type, o.stat
            order by g.game_date, g.game_id
        ) as game_num
    from games g
    cross join lateral (values ('points', g.points > 0), ('goals', g.goals > 0)) as o(stat, hit)
),

runs as (
    -- gaps and islands: game number minus the count of same results so far is constant
    -- along a run, so it labels the run
    select
        player_id, season, game_type, stat, hit, game_num,
        game_num - row_number() over (
            partition by player_id, season, game_type, stat, hit order by game_num
        ) as run_id
    from outcomes
),

run_lengths as (
    select player_id, season, game_type, stat, hit, run_id,
        count(*)        as games,
        max(game_num)   as last_game
    from runs
    group by 1, 2, 3, 4, 5, 6
),

per_stat as (
    select
        player_id, season, game_type, stat,
        coalesce(sum(games) filter (where hit), 0)::float       as n_yes,
        coalesce(sum(games) filter (where not hit), 0)::float   as n_no,
        count(*)                                                as runs,
        coalesce(max(games) filter (where hit), 0)              as longest_streak,
        coalesce(max(games) filter (where not hit), 0)          as longest_drought,
        -- the run his latest game is part of: +5 = 5-game streak, -3 = 3-game drought
        (array_agg(case when hit then games else -games end order by last_game desc))[1]
                                                                as current_run
    from run_lengths
    group by 1, 2, 3, 4
),

scored as (
    select *, n_yes + n_no as n, {{ runs_test('n_yes', 'n_no', 'runs') }} as streakiness
    from per_stat
),

multi_point as (
    select player_id, season, game_type, count(*) filter (where points >= 2) as multi_point_games
    from games
    group by 1, 2, 3
)

select
    m.player_id,
    m.season,
    m.game_type,
    max(s.streakiness)      filter (where s.stat = 'points')    as point_streakiness,
    max(s.streakiness)      filter (where s.stat = 'goals')     as goal_streakiness,
    max(s.n_yes / s.n)      filter (where s.stat = 'points')    as point_game_pct,
    max(s.longest_streak)   filter (where s.stat = 'points')    as longest_point_streak,
    max(s.longest_drought)  filter (where s.stat = 'points')    as longest_point_drought,
    max(s.current_run)      filter (where s.stat = 'points')    as current_point_run,
    max(s.longest_streak)   filter (where s.stat = 'goals')     as longest_goal_streak,
    max(s.longest_drought)  filter (where s.stat = 'goals')     as longest_goal_drought,
    m.multi_point_games
from multi_point m
join scored s
    on s.player_id = m.player_id and s.season = m.season and s.game_type = m.game_type
group by m.player_id, m.season, m.game_type, m.multi_point_games
