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
    (coalesce(x.xga_pk, 0) - coalesce(x.ga_pk, 0))::float                   as gsax_pk
from box b
join {{ ref('dim_players') }} p on p.player_id = b.player_id
left join xg x
    on x.player_id = b.player_id and x.season = b.season and x.game_type = b.game_type
