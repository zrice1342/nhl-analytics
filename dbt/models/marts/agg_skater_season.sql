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
        sum(s.toi_seconds)                              as toi_seconds,
        -- scorer-recorded events: arenas count these differently, so compare with care
        sum(s.hits)                                     as hits,
        sum(s.blocked_shots)                            as blocked_shots,
        sum(s.takeaways)                                as takeaways,
        sum(s.giveaways)                                as giveaways
    from {{ ref('fct_skater_game_stats') }} s
    join {{ ref('dim_teams') }} t on t.team_id = s.team_id
    group by 1, 2, 3
),

on_ice as (
    select
        oi.player_id,
        oi.season,
        oi.game_type,
        sum(oi.cf_5v5)             as cf,
        sum(oi.ca_5v5)             as ca,
        sum(oi.xgf_5v5)            as xgf,
        sum(oi.xga_5v5)            as xga,
        sum(oi.team_cf_5v5)        as team_cf,
        sum(oi.team_ca_5v5)        as team_ca,
        sum(oi.team_xgf_5v5)       as team_xgf,
        sum(oi.team_xga_5v5)       as team_xga,
        sum(oi.toi_5v5_seconds) as toi_5v5_seconds,
        sum(tg.toi_5v5_seconds) as team_toi_5v5_seconds,
        sum(tg.pp_xgf)          as team_pp_xgf,
        sum(tg.pp_toi_seconds)  as team_pp_toi_seconds,
        sum(tg.pk_xga)          as team_pk_xga,
        sum(tg.pk_toi_seconds)  as team_pk_toi_seconds,
        count(*)                as gp_with_shifts
    from {{ ref('fct_skater_game_on_ice') }} oi
    -- the on-ice model only has games with NHL shift data, so team TOI covers the same games
    join {{ ref('fct_team_game_situational') }} tg
        on tg.game_id = oi.game_id and tg.team_id = oi.team_id
    group by 1, 2, 3
),

penalties as (
    -- Matches NHL.com exactly for every 2024-25 skater: "taken" leaves out penalty shots
    -- (0-minute calls), "drawn" includes them. Bench minors have no committer.
    select player_id, season, game_type,
        count(*) filter (where kind = 'taken')  as penalties_taken,
        count(*) filter (where kind = 'drawn')  as penalties_drawn
    from (
        select p.penalty_committed_by_player_id as player_id, g.season, g.game_type, 'taken' as kind
        from {{ ref('stg_plays') }} p
        join {{ ref('stg_games') }} g on g.game_id = p.game_id
        where p.event_type = 'penalty' and p.penalty_minutes > 0

        union all

        select p.penalty_drawn_by_player_id, g.season, g.game_type, 'drawn'
        from {{ ref('stg_plays') }} p
        join {{ ref('stg_games') }} g on g.game_id = p.game_id
        where p.event_type = 'penalty'
    ) e
    where player_id is not null
    group by 1, 2, 3
),

penalty_power_plays as (
    -- For the impact number, only penalties that give the other team a power play
    -- count, the same way the team model counts PP opportunities: penalties at the same
    -- moment offset (coincidental minors, fighting majors), a double minor is two,
    -- misconducts and penalty shots are zero. If a team takes more penalties than the
    -- other at once, each of its penalties gets an equal share of the power plays.
    -- Summed over a team this is exactly its times shorthanded.
    select
        game_id,
        penalty_committed_by_player_id,
        penalty_drawn_by_player_id,
        units * greatest(2 * team_units - moment_units, 0)::float / team_units as power_plays
    from (
        select
            p.game_id,
            p.penalty_committed_by_player_id,
            p.penalty_drawn_by_player_id,
            case when p.penalty_minutes = 4 then 2 else 1 end as units,
            sum(case when p.penalty_minutes = 4 then 2 else 1 end)
                over (partition by p.game_id, p.period, p.period_seconds, p.event_team_id) as team_units,
            sum(case when p.penalty_minutes = 4 then 2 else 1 end)
                over (partition by p.game_id, p.period, p.period_seconds)                  as moment_units
        from {{ ref('stg_plays') }} p
        where p.event_type = 'penalty'
          and p.penalty_minutes in (2, 4, 5)
          and p.period_type <> 'SO'
    ) m
),

power_plays as (
    select v.player_id, g.season, g.game_type,
        sum(pp.power_plays) filter (where v.kind = 'drawn') as pp_drawn,
        sum(pp.power_plays) filter (where v.kind = 'taken') as pp_taken
    from penalty_power_plays pp
    join {{ ref('stg_games') }} g on g.game_id = pp.game_id
    cross join lateral (values
        (pp.penalty_drawn_by_player_id, 'drawn'),
        (pp.penalty_committed_by_player_id, 'taken')
    ) v(player_id, kind)
    where v.player_id is not null
    group by 1, 2, 3
),

by_situation as (
    select
        player_id,
        season,
        game_type,
        max(primary_assists_per60) filter (where situation = '5v5')    as primary_assists_per60_5v5,
        max(points_per60) filter (where situation = '5v5')             as points_per60_5v5,
        max(points_per60) filter (where situation = 'pp')              as pp_points_per60,
        max(toi_seconds) filter (where situation = 'pp')               as pp_toi_seconds,
        max(toi_seconds) filter (where situation = 'pk')               as pk_toi_seconds,
        max(xgf) filter (where situation = 'pp')                       as pp_xgf,
        max(xga) filter (where situation = 'pk')                       as pk_xga
    from {{ ref('agg_skater_season_situation') }}
    group by 1, 2, 3
),

league_rates as (
    select t.season, t.game_type,
        -- what one net power play is worth in goals: PP goals minus shorthanded goals
        -- allowed, per power play (about 0.19 in the regular season)
        (sum(t.pp_goals) - sum(t.sh_goals))::float / nullif(sum(t.pp_opportunities), 0) as goals_per_pp,
        -- per skater-second, from the players' own on-ice totals, so the PP and PK parts
        -- sum to exactly zero over the league (team-time rates don't: 5-on-3 kills have
        -- 3 skaters but many shots, so skaters per second != skaters per shot)
        max(p.pp_xgf_per_sec)                                                         as pp_xgf_per_sec,
        max(p.pk_xga_per_sec)                                                         as pk_xga_per_sec
    from {{ ref('agg_team_season') }} t
    join (
        select season, game_type,
            sum(xgf) filter (where situation = 'pp') / nullif(sum(toi_seconds) filter (where situation = 'pp'), 0) as pp_xgf_per_sec,
            sum(xga) filter (where situation = 'pk') / nullif(sum(toi_seconds) filter (where situation = 'pk'), 0) as pk_xga_per_sec
        from {{ ref('agg_skater_season_situation') }}
        group by 1, 2
    ) p on p.season = t.season and p.game_type = t.game_type
    group by 1, 2
),

impact as (
    -- Goals above average, in parts. On-ice goals belong to all five skaters, so each
    -- team-play part is split five ways (otherwise the parts add up to 5x the team's goals).
    --   5v5 offence = (xGF - team xGF rate without him * his TOI) / 5
    --   5v5 defence = (team xGA rate without him * his TOI - xGA) / 5
    --   PP / PK     = (on-ice xG vs the LEAGUE-average PP/PK rate) / 5 (PK: / 4). The first PP unit
    --                 gets both more time and better players, so a "without him" baseline
    --                 would make almost every first-unit player look positive.
    -- Plus finishing (goals - ixG) and penalties (net power plays drawn * value of a power play).
    -- Like any "rel" stat it still carries some teammate and usage effects; it is not RAPM.
    select
        o.player_id, o.season, o.game_type,
        (o.xgf - o.toi_5v5_seconds
            * (o.team_xgf - o.xgf) / nullif(o.team_toi_5v5_seconds - o.toi_5v5_seconds, 0)) / 5        as ev_offence,
        (o.toi_5v5_seconds
            * (o.team_xga - o.xga) / nullif(o.team_toi_5v5_seconds - o.toi_5v5_seconds, 0) - o.xga) / 5 as ev_defence,
        coalesce(sit.pp_xgf - sit.pp_toi_seconds * lr.pp_xgf_per_sec, 0) / 5                          as pp,
        -- four skaters kill a penalty, so PK credit is split four ways
        coalesce(sit.pk_toi_seconds * lr.pk_xga_per_sec - sit.pk_xga, 0) / 4                          as pk
    from on_ice o
    left join by_situation sit
        on sit.player_id = o.player_id and sit.season = o.season and sit.game_type = o.game_type
    left join league_rates lr
        on lr.season = o.season and lr.game_type = o.game_type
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
    (3600.0 * o.xgf / nullif(o.toi_5v5_seconds, 0))::float              as xgf_per60_5v5,

    -- playmaking
    ((b.goals + b.primary_assists)::float / nullif(b.points, 0))        as primary_points_pct,
    sit.primary_assists_per60_5v5,
    sit.points_per60_5v5,
    sit.pp_points_per60,
    sit.pp_toi_seconds,

    -- defence (5v5 on-ice: lower is better)
    (3600.0 * o.ca  / nullif(o.toi_5v5_seconds, 0))::float              as ca_per60_5v5,
    (3600.0 * o.xga / nullif(o.toi_5v5_seconds, 0))::float              as xga_per60_5v5,
    -- with him on the ice minus his team without him, per 60 minutes
    (3600.0 * o.xga / nullif(o.toi_5v5_seconds, 0)
        - 3600.0 * (o.team_xga - o.xga)
          / nullif(o.team_toi_5v5_seconds - o.toi_5v5_seconds, 0))::float as xga_per60_rel_5v5,
    sit.pk_toi_seconds,
    (sit.pk_toi_seconds::float / nullif(o.gp_with_shifts, 0))           as pk_toi_per_gp,
    coalesce(pen.penalties_taken, 0)                                    as penalties_taken,
    coalesce(pen.penalties_drawn, 0)                                    as penalties_drawn,
    coalesce(pen.penalties_drawn, 0) - coalesce(pen.penalties_taken, 0) as penalty_diff,
    (3600.0 * (coalesce(pen.penalties_drawn, 0) - coalesce(pen.penalties_taken, 0))
        / nullif(b.toi_seconds, 0))::float                              as penalty_diff_per60,
    b.hits,
    b.blocked_shots,
    b.takeaways,
    b.giveaways,

    -- streaks (see agg_skater_streaks)
    st.point_streakiness,
    st.goal_streakiness,
    st.point_game_pct,
    st.longest_point_streak,
    st.longest_point_drought,
    st.current_point_run,
    st.longest_goal_streak,
    st.longest_goal_drought,
    st.multi_point_games,

    -- usage context
    u.oz_faceoff_pct,
    u.qot_xgf_pct,
    u.qoc_xgf_pct,

    -- goals above average (see the impact CTE); null without shift data
    im.ev_offence::float                                                as impact_ev_offence,
    im.ev_defence::float                                                as impact_ev_defence,
    im.pp::float                                                        as impact_pp,
    im.pk::float                                                        as impact_pk,
    (b.goals - coalesce(i.ixg, 0))::float                               as impact_finishing,
    ((coalesce(ppl.pp_drawn, 0) - coalesce(ppl.pp_taken, 0)) * lr.goals_per_pp)::float
                                                                        as impact_penalties,
    (im.ev_offence + im.ev_defence + im.pp + im.pk
        + (b.goals - coalesce(i.ixg, 0))
        + (coalesce(ppl.pp_drawn, 0) - coalesce(ppl.pp_taken, 0)) * lr.goals_per_pp)::float
                                                                        as impact_total,

    -- points minus a sustainable pace (see agg_skater_scoring_breakdown): regular season,
    -- players with enough games for the breakdown only
    (sb.actual_points - sb.sustainable_points)::float                   as points_vs_sustainable
from box b
join {{ ref('dim_players') }} p on p.player_id = b.player_id
left join on_ice o
    on o.player_id = b.player_id and o.season = b.season and o.game_type = b.game_type
left join individual i
    on i.player_id = b.player_id and i.season = b.season and i.game_type = b.game_type
left join penalties pen
    on pen.player_id = b.player_id and pen.season = b.season and pen.game_type = b.game_type
left join power_plays ppl
    on ppl.player_id = b.player_id and ppl.season = b.season and ppl.game_type = b.game_type
left join by_situation sit
    on sit.player_id = b.player_id and sit.season = b.season and sit.game_type = b.game_type
left join impact im
    on im.player_id = b.player_id and im.season = b.season and im.game_type = b.game_type
left join league_rates lr
    on lr.season = b.season and lr.game_type = b.game_type
left join {{ ref('agg_skater_streaks') }} st
    on st.player_id = b.player_id and st.season = b.season and st.game_type = b.game_type
left join {{ ref('agg_skater_usage') }} u
    on u.player_id = b.player_id and u.season = b.season and u.game_type = b.game_type
left join {{ ref('agg_skater_scoring_breakdown') }} sb
    on  sb.player_id = b.player_id and sb.season = b.season and b.game_type = 2
    and sb.baseline_type = 'position' and sb.qualifies
