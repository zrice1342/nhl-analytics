-- Season stats per goalie. GSAx (goals saved above expected) = expected goals on the
-- unblocked shots he faced minus the goals he allowed on them: positive means he
-- stopped more than an average goalie would have on the same shots.
with box as (
    select
        g.player_id,
        g.season,
        g.game_type,
        count(*) filter (where g.played)                        as gp,
        count(*) filter (where g.is_starter)                    as starts,
        count(*) filter (where g.decision = 'W')                as wins,
        count(*) filter (where g.decision = 'L')                as losses,
        count(*) filter (where g.decision = 'O')                as ot_losses,
        sum(g.toi_seconds)                                      as toi_seconds,
        sum(g.shots_against)                                    as shots_against,
        sum(g.saves)                                            as saves,
        sum(g.goals_against)                                    as goals_against,
        string_agg(distinct t.abbrev, '/' order by t.abbrev)    as teams
    from {{ ref('fct_goalie_game_stats') }} g
    join {{ ref('dim_teams') }} t on t.team_id = g.team_id
    where g.played
    group by 1, 2, 3
),

xg as (
    select
        x.player_id,
        gm.season,
        gm.game_type,
        sum(x.fenwick_against)                                                  as fenwick_against,
        sum(x.xga)                                                              as xga,
        sum(x.goals_against)                                                    as goals_against_xg,
        sum(x.xga) filter (where x.situation = '5v5')                           as xga_5v5,
        sum(x.goals_against) filter (where x.situation = '5v5')                 as ga_5v5,
        sum(x.shots_against) filter (where x.situation = '5v5')                 as sa_5v5,
        sum(x.xga) filter (where x.situation = 'pk')                            as xga_pk,
        sum(x.goals_against) filter (where x.situation = 'pk')                  as ga_pk,
        sum(x.shots_against) filter (where x.situation = 'pk')                  as sa_pk
    from {{ ref('fct_goalie_game_xg') }} x
    join {{ ref('stg_games') }} gm on gm.game_id = x.game_id
    group by 1, 2, 3
),

danger as (
    -- shot danger by xG: low < 0.04, medium 0.04-0.12, high >= 0.12. In 2024-25 high-danger
    -- shots are ~19% of unblocked shots but ~48% of goals.
    select
        goalie_in_net_id                                                        as player_id,
        season,
        game_type,
        count(*) filter (where is_on_goal and xg < 0.04)                        as sa_low,
        count(*) filter (where is_goal and xg < 0.04)                           as ga_low,
        count(*) filter (where is_on_goal and xg >= 0.04 and xg < 0.12)         as sa_med,
        count(*) filter (where is_goal and xg >= 0.04 and xg < 0.12)            as ga_med,
        count(*) filter (where is_on_goal and xg >= 0.12)                       as sa_high,
        count(*) filter (where is_goal and xg >= 0.12)                          as ga_high,
        coalesce(sum(xg) filter (where xg >= 0.12), 0)                          as xga_high,
        -- GSAx per tier, on every unblocked shot (like the season GSAx): the 3 add up to it
        count(*) filter (where xg < 0.04)                                       as fa_low,
        count(*) filter (where xg >= 0.04 and xg < 0.12)                        as fa_med,
        count(*) filter (where xg >= 0.12)                                      as fa_high,
        coalesce(sum(xg - is_goal::int) filter (where xg < 0.04), 0)            as gsax_low,
        coalesce(sum(xg - is_goal::int) filter (where xg >= 0.04 and xg < 0.12), 0) as gsax_med
    from {{ ref('fct_shots_xg') }}
    where goalie_in_net_id is not null and is_fenwick
    group by 1, 2, 3
),

starts as (
    -- quality / really bad starts: see fct_goalie_starts for the definitions
    select
        player_id,
        season,
        game_type,
        count(*) filter (where is_quality_start)        as quality_starts,
        count(*) filter (where is_really_bad_start)     as really_bad_starts
    from {{ ref('fct_goalie_starts') }}
    group by 1, 2, 3
)

select
    b.player_id,
    b.season,
    b.game_type,
    p.player_name,
    b.teams,
    b.gp,
    b.starts,
    b.wins,
    b.losses,
    b.ot_losses,
    b.toi_seconds,
    b.shots_against,
    b.saves,
    b.goals_against,
    coalesce(x.fenwick_against, 0)                                          as fenwick_against,
    coalesce(x.xga, 0)::float                                               as xga,

    -- ratios: computed from season sums; never aggregate these further
    (b.saves::float / nullif(b.shots_against, 0))                           as save_pct,
    (3600.0 * b.goals_against / nullif(b.toi_seconds, 0))::float            as gaa,
    (coalesce(x.xga, 0) - coalesce(x.goals_against_xg, 0))::float           as gsax,
    (3600.0 * (coalesce(x.xga, 0) - coalesce(x.goals_against_xg, 0))
        / nullif(b.toi_seconds, 0))::float                                  as gsax_per60,
    (3600.0 * x.xga / nullif(b.toi_seconds, 0))::float                      as xga_per60,
    (1 - x.ga_5v5::float / nullif(x.sa_5v5, 0))                             as save_pct_5v5,
    (coalesce(x.xga_5v5, 0) - coalesce(x.ga_5v5, 0))::float                 as gsax_5v5,
    (1 - x.ga_pk::float / nullif(x.sa_pk, 0))                               as save_pct_pk,
    (coalesce(x.xga_pk, 0) - coalesce(x.ga_pk, 0))::float                   as gsax_pk,

    -- by shot danger (save % on shots on goal)
    coalesce(d.sa_high, 0)                                                  as shots_against_high,
    (1 - d.ga_low::float  / nullif(d.sa_low, 0))                            as save_pct_low,
    (1 - d.ga_med::float  / nullif(d.sa_med, 0))                            as save_pct_med,
    (1 - d.ga_high::float / nullif(d.sa_high, 0))                           as save_pct_high,
    (coalesce(d.xga_high, 0) - coalesce(d.ga_high, 0))::float               as gsax_high,
    coalesce(d.gsax_low, 0)::float                                          as gsax_low,
    coalesce(d.gsax_med, 0)::float                                          as gsax_med,
    coalesce(d.fa_low, 0)                                                   as fenwick_against_low,
    coalesce(d.fa_med, 0)                                                   as fenwick_against_med,
    coalesce(d.fa_high, 0)                                                  as fenwick_against_high,

    -- consistency
    coalesce(st.quality_starts, 0)                                          as quality_starts,
    (st.quality_starts::float / nullif(b.starts, 0))                        as quality_start_pct,
    coalesce(st.really_bad_starts, 0)                                       as really_bad_starts,
    -- see agg_goalie_consistency
    c.volatility,
    c.gsax_streakiness,
    c.gsax_per_start_sd
from box b
join {{ ref('dim_players') }} p on p.player_id = b.player_id
left join xg x
    on x.player_id = b.player_id and x.season = b.season and x.game_type = b.game_type
left join danger d
    on d.player_id = b.player_id and d.season = b.season and d.game_type = b.game_type
left join starts st
    on st.player_id = b.player_id and st.season = b.season and st.game_type = b.game_type
left join {{ ref('agg_goalie_consistency') }} c
    on c.player_id = b.player_id and c.season = b.season and c.game_type = b.game_type
