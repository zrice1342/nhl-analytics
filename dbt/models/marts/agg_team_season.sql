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

team_shots as (
    -- every unblocked shot twice: +1 for the shooting team, -1 for the defending team
    select shooting_team_id as team_id, season, game_type, 1 as sign, xg, is_goal, is_5v5,
           shooter_situation, goalie_in_net_id is null as empty_net
    from {{ ref('fct_shots_xg') }}
    where is_fenwick

    union all

    select defending_team_id, season, game_type, -1, xg, is_goal, is_5v5,
           shooter_situation, goalie_in_net_id is null
    from {{ ref('fct_shots_xg') }}
    where is_fenwick
),

goal_breakdown as (
    -- Goal differential = xG differential by situation (shots with a goalie in net)
    --   + finishing (goals - xG on own shots) + goaltending (xG - goals on shots faced)
    --   + empty-net goal differential + whatever no shot explains (the final select)
    select
        team_id,
        season,
        game_type,
        coalesce(sum(sign * xg) filter (where not empty_net and is_5v5), 0)                        as gd_xg_5v5,
        coalesce(sum(sign * xg) filter (where not empty_net and shooter_situation in ('pp', 'pk')), 0) as gd_xg_special,
        coalesce(sum(sign * xg) filter (
            where not empty_net and not is_5v5 and shooter_situation not in ('pp', 'pk')), 0)      as gd_xg_other,
        coalesce(sum(is_goal::int - xg) filter (where sign = 1 and not empty_net), 0)             as gd_finishing,
        coalesce(sum(xg - is_goal::int) filter (where sign = -1 and not empty_net), 0)            as gd_goaltending,
        coalesce(sum(sign * is_goal::int) filter (where empty_net), 0)                            as gd_empty_net
    from team_shots
    group by 1, 2, 3
),

scored_shots as (
    -- score at each shot, from the home side: goals before it in the game
    select
        game_id, season, game_type, shooting_team_id, defending_team_id, is_home, is_5v5, xg,
        coalesce(sum(case when is_goal then (case when is_home then 1 else -1 end) else 0 end) over (
            partition by game_id order by period, period_seconds, event_id
            rows between unbounded preceding and 1 preceding
        ), 0)                                                                   as home_lead
    from {{ ref('fct_shots_xg') }}
    where is_fenwick
),

state_shots as (
    -- 5v5 shots with the shooting team's score state (lead capped at +/-3) and venue
    select
        season, game_type, shooting_team_id, defending_team_id, is_home, xg,
        greatest(-3, least(3, case when is_home then home_lead else -home_lead end)) as lead
    from scored_shots
    where is_5v5 and xg is not null
),

state_share as (
    -- league share of 5v5 xG taken by a team in each score state and venue. Trailing
    -- teams push and leading teams sit back, so raw shares drift away from 50%.
    select
        a.season, a.game_type, a.lead, a.is_home,
        a.xg / nullif(a.xg + b.xg, 0)                                           as share
    from (select season, game_type, lead, is_home, sum(xg) as xg from state_shots group by 1, 2, 3, 4) a
    join (select season, game_type, lead, is_home, sum(xg) as xg from state_shots group by 1, 2, 3, 4) b
        on b.season = a.season and b.game_type = a.game_type
       and b.lead = -a.lead and b.is_home <> a.is_home
),

score_adjusted as (
    -- Score-and-venue adjustment: each shot weighted by 0.5 / (league share in its state),
    -- so a trailing team's extra shots count for less. One weight per shot keeps the
    -- league's adjusted xGF equal to its adjusted xGA.
    select team_id, season, game_type, sum(adj_for) as sva_xgf, sum(adj_against) as sva_xga
    from (
        select st.shooting_team_id as team_id, st.season, st.game_type,
               st.xg * 0.5 / sh.share as adj_for, 0::float as adj_against
        from state_shots st
        join state_share sh using (season, game_type, lead, is_home)

        union all

        select st.defending_team_id, st.season, st.game_type, 0, st.xg * 0.5 / sh.share
        from state_shots st
        join state_share sh using (season, game_type, lead, is_home)
    ) w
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
    (sa.sva_xgf / nullif(sa.sva_xgf + sa.sva_xga, 0))::float            as sva_xgf_pct_5v5,

    -- where the goal differential came from; the parts add up to goal_diff exactly
    gb.gd_xg_5v5::float                                                 as gd_xg_5v5,
    gb.gd_xg_special::float                                             as gd_xg_special,
    gb.gd_xg_other::float                                               as gd_xg_other,
    gb.gd_finishing::float                                              as gd_finishing,
    gb.gd_goaltending::float                                            as gd_goaltending,
    gb.gd_empty_net                                                     as gd_empty_net,
    (s.goals_for - s.goals_against
        - gb.gd_xg_5v5 - gb.gd_xg_special - gb.gd_xg_other
        - gb.gd_finishing - gb.gd_goaltending - gb.gd_empty_net)::float as gd_unexplained,
    -- PDO: 5v5 shooting % + save %; ~1.000 on average, far from it usually means luck
    (s.gf_5v5::float / nullif(s.sf_5v5, 0)
        + 1 - s.ga_5v5::float / nullif(s.sa_5v5, 0))                   as pdo_5v5
from season s
join {{ ref('dim_teams') }} t on t.team_id = s.team_id
left join goaltending gk
    on gk.team_id = s.team_id and gk.season = s.season and gk.game_type = s.game_type
left join goal_breakdown gb
    on gb.team_id = s.team_id and gb.season = s.season and gb.game_type = s.game_type
left join score_adjusted sa
    on sa.team_id = s.team_id and sa.season = s.season and sa.game_type = s.game_type
