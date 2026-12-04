with team_games as (
    select
        t.team_id,
        t.season,
        t.game_type,
        t.result,
        t.standings_points,
        -- the official game score credits the shootout winner one goal; NHL season
        -- GF/GA exclude it (verified: exact match for all 32 teams in 2024-25)
        t.goals_for     - case when t.last_period_type = 'SO' and t.result = 'W'  then 1 else 0 end as goals_for,
        t.goals_against - case when t.last_period_type = 'SO' and t.result <> 'W' then 1 else 0 end as goals_against,
        t.shots_for,
        t.shots_against,
        t.pp_goals,
        t.sh_goals,
        opp.pp_goals            as pp_goals_against,
        s.cf_5v5, s.ca_5v5, s.ff_5v5, s.fa_5v5, s.sf_5v5, s.sa_5v5,
        s.gf_5v5, s.ga_5v5, s.xgf_5v5, s.xga_5v5,
        s.toi_5v5_seconds, s.pp_toi_seconds, s.pk_toi_seconds,
        s.pp_xgf, s.pk_xga, s.pp_opportunities, s.times_shorthanded
    from {{ ref('fct_team_game_stats') }} t
    join {{ ref('fct_team_game_stats') }} opp
        on opp.game_id = t.game_id and opp.team_id = t.opponent_team_id
    join {{ ref('fct_team_game_situational') }} s
        on s.game_id = t.game_id and s.team_id = t.team_id
),

goaltending as (
    -- team GSAx: all its goalies together (empty-net goals have no goalie and don't count)
    select x.team_id, gm.season, gm.game_type, sum(x.xga) - sum(x.goals_against) as gsax
    from {{ ref('fct_goalie_game_xg') }} x
    join {{ ref('stg_games') }} gm on gm.game_id = x.game_id
    group by 1, 2, 3
),

season as (
    select
        team_id,
        season,
        game_type,
        count(*)                                    as gp,
        count(*) filter (where result = 'W')        as wins,
        count(*) filter (where result = 'L')        as losses,
        count(*) filter (where result = 'OTL')      as ot_losses,
        sum(standings_points)                       as points,
        sum(goals_for)                              as goals_for,
        sum(goals_against)                          as goals_against,
        sum(shots_for)                              as shots_for,
        sum(shots_against)                          as shots_against,
        sum(pp_goals)                               as pp_goals,
        sum(pp_opportunities)                       as pp_opportunities,
        sum(pp_goals_against)                       as pp_goals_against,
        sum(times_shorthanded)                      as times_shorthanded,
        sum(sh_goals)                               as sh_goals,
        sum(pp_toi_seconds)                         as pp_toi_seconds,
        sum(pk_toi_seconds)                         as pk_toi_seconds,
        sum(pp_xgf)                                 as pp_xgf,
        sum(pk_xga)                                 as pk_xga,
        sum(cf_5v5)                                 as cf_5v5,
        sum(ca_5v5)                                 as ca_5v5,
        sum(ff_5v5)                                 as ff_5v5,
        sum(fa_5v5)                                 as fa_5v5,
        sum(sf_5v5)                                 as sf_5v5,
        sum(sa_5v5)                                 as sa_5v5,
        sum(gf_5v5)                                 as gf_5v5,
        sum(ga_5v5)                                 as ga_5v5,
        sum(xgf_5v5)                                as xgf_5v5,
        sum(xga_5v5)                                as xga_5v5,
        sum(toi_5v5_seconds)                        as toi_5v5_seconds
    from team_games
    group by 1, 2, 3
)

select
    s.team_id,
    s.season,
    s.game_type,
    t.abbrev,
    t.team_name,
    s.gp,
    s.wins,
    s.losses,
    s.ot_losses,
    s.points,

    -- counting stats (all situations)
    s.goals_for,
    s.goals_against,
    s.goals_for - s.goals_against                                       as goal_diff,
    s.shots_for,
    s.shots_against,
    s.pp_goals,
    s.pp_opportunities,
    s.pp_goals_against,
    s.times_shorthanded,
    s.sh_goals,
    s.pp_toi_seconds,
    s.pk_toi_seconds,
    s.pp_xgf::float                                                     as pp_xgf,
    s.pk_xga::float                                                     as pk_xga,

    -- 5v5 counts
    s.cf_5v5,
    s.ca_5v5,
    s.gf_5v5,
    s.ga_5v5,
    s.xgf_5v5,
    s.xga_5v5,
    s.toi_5v5_seconds,

    -- ratios: computed from season sums; never aggregate these further
    (s.points::float / (2 * s.gp))                                      as point_pct,
    (s.goals_for::float / s.gp)                                         as goals_for_per_game,
    (s.goals_against::float / s.gp)                                     as goals_against_per_game,
    (s.pp_goals::float / nullif(s.pp_opportunities, 0))                 as pp_pct,
    (1 - s.pp_goals_against::float / nullif(s.times_shorthanded, 0))    as pk_pct,
    (3600.0 * s.pp_xgf / nullif(s.pp_toi_seconds, 0))::float            as pp_xgf_per60,
    (3600.0 * s.pk_xga / nullif(s.pk_toi_seconds, 0))::float            as pk_xga_per60,
    (3600.0 * s.pp_goals / nullif(s.pp_toi_seconds, 0))::float          as pp_goals_per60,
    (3600.0 * s.pp_goals_against / nullif(s.pk_toi_seconds, 0))::float  as pk_goals_against_per60,
    (s.cf_5v5::float / nullif(s.cf_5v5 + s.ca_5v5, 0))                  as cf_pct_5v5,
    (s.ff_5v5::float / nullif(s.ff_5v5 + s.fa_5v5, 0))                  as ff_pct_5v5,
    (s.xgf_5v5 / nullif(s.xgf_5v5 + s.xga_5v5, 0))::float               as xgf_pct_5v5,
    (s.gf_5v5::float / nullif(s.gf_5v5 + s.ga_5v5, 0))                  as gf_pct_5v5,
    (3600.0 * s.xgf_5v5 / nullif(s.toi_5v5_seconds, 0))::float          as xgf_per60_5v5,
    (3600.0 * s.xga_5v5 / nullif(s.toi_5v5_seconds, 0))::float          as xga_per60_5v5,
    coalesce(gk.gsax, 0)::float                                         as gsax,
    -- PDO: 5v5 shooting % + save %; ~1.000 on average, far from it usually means luck
    (s.gf_5v5::float / nullif(s.sf_5v5, 0)
        + 1 - s.ga_5v5::float / nullif(s.sa_5v5, 0))                   as pdo_5v5
from season s
join {{ ref('dim_teams') }} t on t.team_id = s.team_id
left join goaltending gk
    on gk.team_id = s.team_id and gk.season = s.season and gk.game_type = s.game_type
