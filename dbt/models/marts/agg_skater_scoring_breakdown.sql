{#
  Scoring breakdown: why a skater has more or fewer points than a baseline, split into
  factors. One row per player x regular season x baseline ('normal' or 'position').

  Per game state s (5v5, pp, other), leaving out empty-net points:
      P_s = GP * (TOI_s / GP) * (xGF_s / TOI_s) * (GF_s / xGF_s) * (P_s / GF_s)
            games  ice time      chance creation   finishing         involvement (IPP)
  The terms cancel, so the product is exactly his points. The baseline is the same
  product with baseline factors at his GP. LMDI turns the factor changes into points:
      L = (P1 - P0) / (ln P1 - ln P0),   contribution_k = L * ln(x_k1 / x_k0)
  and the contributions add up exactly to P1 - P0. Each state is done separately, then
  the states are summed per factor.

  Finishing is split into "his shots" and "teammates" by each part's goals above the
  baseline rate. When those point opposite ways the split is meaningless, so the row has
  one net finishing number instead (finish_split = false) and both goal counts.

  Baselines:
    normal   - his two previous regular seasons, weighted (var breakdown_prior_weights),
               as per-game rates at his current GP. Only with breakdown_min_prior_gp games.
    position - the average forward or defenceman this season, at his GP and at his own
               ice time: an average player's scoring rates at his minutes. Ice time
               cancels (contrib_toi = 0), so the bars are rate differences only; against
               the position the ice-time bar would only restate that good players play
               more.
  Finishing and IPP baselines are shrunk toward the position mean (seed
  scoring_shrinkage, fitted by ml/breakdown/fit_shrinkage.py), never raw.

  Sustainable pace: his ice time and chances as they are, teammates finishing at the
  league rate, his own finishing and IPP shrunk using this season and the two before.

  Only games with NHL shift data count (TOI is needed); gp / points vs gp_all /
  points_all says how much of his season that is.
#}
{% set weights = var('breakdown_prior_weights') %}
{% set w_recent = weights[0] %}
{% set w_older = weights[1] %}

with games as (
    select *
    from {{ ref('fct_skater_game_state') }}
    where game_type = 2 and has_shift_data
),

season_state as (
    -- the position he played most that season (a few players move between F and D) comes
    -- from a window, not a join: joins on these CTEs make Postgres guess row counts badly
    select
        player_id,
        season,
        state,
        case when 2 * sum(sum(is_forward::int)) over w > sum(count(*)) over w then 'F' else 'D' end
                                            as position_group,
        count(*)                            as gp,      -- one row per game per state
        sum(toi_seconds) / 3600.0           as toi_h,
        sum(points)::float                  as p,
        sum(g)::float                       as g,
        sum(ixg)                            as ixg,
        sum(onice_gf)::float                as gf,
        sum(onice_xgf)                      as xgf,
        sum(en_points)::float               as en
    from games
    group by 1, 2, 3
    window w as (partition by player_id, season)
),

shrink as (
    -- one row per state and position: each noisy factor's mean and k side by side
    select
        state,
        position_group,
        max(mean) filter (where factor = 'finish_own')  as own_mean,
        max(k)    filter (where factor = 'finish_own')  as own_k,
        max(mean) filter (where factor = 'finish_tm')   as tm_mean,
        max(k)    filter (where factor = 'finish_tm')   as tm_k,
        max(mean) filter (where factor = 'ipp')         as ipp_mean,
        max(k)    filter (where factor = 'ipp')         as ipp_k
    from {{ ref('scoring_shrinkage') }}
    group by 1, 2
),

position_avg as (
    -- the average player of a position group: totals over everyone, per game state
    select
        season,
        position_group,
        state,
        sum(toi_h) / sum(gp)                                    as pa_t,
        sum(xgf) / nullif(sum(toi_h), 0)                        as pa_c,
        sum(g) / nullif(sum(xgf), 0)                            as pa_own,
        (sum(gf) - sum(g)) / nullif(sum(xgf), 0)                as pa_tm,
        sum(p) / nullif(sum(gf), 0)                             as pa_i,
        sum(en) / sum(gp)                                       as pa_en
    from season_state
    group by 1, 2, 3
),

inputs as (
    -- this season, plus the two before: weighted (rescaled so the counts stay in real
    -- units: 40 weighted games are still 40 games of evidence for the shrinkage) and raw
    select
        cur.*,
        coalesce(p1.gp, 0) + coalesce(p2.gp, 0)                 as prior_gp,
        {% for col in ['toi_h', 'p', 'g', 'ixg', 'gf', 'xgf', 'en'] %}
        ({{ w_recent }} * coalesce(p1.{{ col }}, 0) + {{ w_older }} * coalesce(p2.{{ col }}, 0)) * coalesce(sum_w.scale, 0) as {{ col }}_w,
        coalesce(p1.{{ col }}, 0) + coalesce(p2.{{ col }}, 0)   as {{ col }}_raw,
        {% endfor %}
        pa.pa_t, pa.pa_c, pa.pa_own, pa.pa_tm, pa.pa_i, pa.pa_en,
        sh.own_mean, sh.own_k, sh.tm_mean, sh.tm_k, sh.ipp_mean, sh.ipp_k
    from season_state cur
    left join season_state p1
        on p1.player_id = cur.player_id and p1.state = cur.state and p1.season = cur.season - 10001
    left join season_state p2
        on p2.player_id = cur.player_id and p2.state = cur.state and p2.season = cur.season - 20002
    join position_avg pa
        on pa.season = cur.season and pa.position_group = cur.position_group and pa.state = cur.state
    join shrink sh
        on sh.state = cur.state and sh.position_group = cur.position_group
    cross join lateral (
        select (coalesce(p1.gp, 0) + coalesce(p2.gp, 0))::float
               / nullif({{ w_recent }} * coalesce(p1.gp, 0) + {{ w_older }} * coalesce(p2.gp, 0), 0) as scale
    ) sum_w
),

actual as (
    -- his factors; one that is 0/0 (no PP time, no goals on ice) carries no information
    -- and stays null here, then takes the baseline's value below
    select
        i.*,
        i.toi_h / i.gp                                  as t1,
        i.xgf / nullif(i.toi_h, 0)                      as c1,
        i.g / nullif(i.xgf, 0)                          as own1,
        (i.gf - i.g) / nullif(i.xgf, 0)                 as tm1,
        i.p / nullif(i.gf, 0)                           as i1,
        -- sustainable: teammates finish at the league rate; his finishing and IPP shrunk
        -- over this season and the two before (unweighted: all of it is evidence)
        coalesce(i.ixg / nullif(i.xgf, 0), 0)
            * (i.g + i.g_raw + i.own_k * i.own_mean) / (i.ixg + i.ixg_raw + i.own_k)
                                                        as own_sus,
        (i.p + i.p_raw + i.ipp_k * i.ipp_mean) / (i.gf + i.gf_raw + i.ipp_k)
                                                        as i_sus
    from inputs i
),

baselines as (
    select
        a.*,
        'normal'                                        as baseline_type,
        a.toi_h_w / nullif(a.prior_gp, 0)               as t0,
        coalesce(a.xgf_w / nullif(a.toi_h_w, 0), a.pa_c) as c0,
        -- shrunk finishing rates, weighted by how much of his on-ice xG came from his own
        -- shots (w0: his past share, or this season's when he had no time in this state)
        w0.share * (a.g_w + a.own_k * a.own_mean) / (a.ixg_w + a.own_k)          as own0,
        (1 - w0.share) * ((a.gf_w - a.g_w) + a.tm_k * a.tm_mean) / ((a.xgf_w - a.ixg_w) + a.tm_k) as tm0,
        (a.p_w + a.ipp_k * a.ipp_mean) / (a.gf_w + a.ipp_k)              as i0,
        a.en_w / nullif(a.prior_gp, 0) * a.gp           as en0
    from actual a
    cross join lateral (
        select coalesce(a.ixg_w / nullif(a.xgf_w, 0), a.ixg / nullif(a.xgf, 0), 0) as share
    ) w0

    union all

    select
        a.*,
        'position',
        a.t1,       -- his own minutes: the ice-time factor cancels
        a.pa_c,
        a.pa_own,
        a.pa_tm,
        a.pa_i,
        a.pa_en * a.gp
    from actual a
),

factors as (
    -- 0 -> 1e-6 so the logs exist; an uninformative (null) factor takes the baseline
    select
        b.player_id, b.season, b.state, b.position_group, b.baseline_type, b.gp, b.prior_gp,
        b.p, b.en, b.en0, b.xgf,
        b.xgf * (b.own_sus + (1 - coalesce(b.ixg / nullif(b.xgf, 0), 0)) * b.tm_mean) * b.i_sus
                                                                        as p_sus,
        greatest(b.own_sus + coalesce(b.tm1, b.tm0, 0), 1e-6)           as f_own_sus,
        greatest(b.i_sus, 1e-6)                                         as i_sus,
        greatest(coalesce(b.t0, 0), 1e-6)                               as t0,
        greatest(coalesce(b.c0, 0), 1e-6)                               as c0,
        greatest(coalesce(b.own0 + b.tm0, 0), 1e-6)                     as f0,
        greatest(coalesce(b.i0, 0), 1e-6)                               as i0,
        b.own0, b.tm0,
        -- minutes per game, his now and the baseline's (for labels, not the math)
        b.t1 * 60                                                       as toi_now,
        coalesce(b.t0, 0) * 60                                          as toi_base,
        greatest(b.t1, 1e-6)                                            as t1,
        greatest(coalesce(b.c1, b.c0, 0), 1e-6)                         as c1,
        greatest(coalesce(b.own1 + b.tm1, b.own0 + b.tm0, 0), 1e-6)     as f1,
        greatest(coalesce(b.i1, b.i0, 0), 1e-6)                         as i1,
        coalesce(b.own1, b.own0)                                        as own1,
        coalesce(b.tm1, b.tm0)                                          as tm1
    from baselines b
),

lmdi as (
    select
        f.*,
        f.gp * f.t0 * f.c0 * f.f0 * f.i0                                as p0,
        f.gp * f.t1 * f.c1 * f.f1 * f.i1                                as p1
    from factors f
),

contributions as (
    select
        l.*,
        ln(l.t1 / l.t0) * w.l                                           as d_toi,
        ln(l.c1 / l.c0) * w.l                                           as d_chances,
        ln(l.f1 / l.f0) * w.l                                           as d_finishing,
        ln(l.i1 / l.i0) * w.l                                           as d_ipp,
        -- finishing in goals: his actual on-ice xG at the actual vs the baseline rates
        l.xgf * (l.own1 - l.own0)                                       as own_goals_vs_base,
        l.xgf * (l.tm1 - l.tm0)                                         as tm_goals_vs_base,
        -- luck: the part of a bar beyond the sustainable estimate (his finishing at its
        -- shrunk talent level with teammates as they are; IPP at its shrunk level)
        ln(l.f1 / l.f_own_sus) * w.l                                    as luck_own,
        ln(l.i1 / l.i_sus) * w.l                                        as luck_ipp
    from lmdi l
    cross join lateral (
        select case
            when abs(l.p1 - l.p0) < 1e-9 then l.p0
            else (l.p1 - l.p0) / (ln(l.p1) - ln(l.p0))
        end as l
    ) w
),

summed as (
    select
        player_id,
        season,
        baseline_type,
        min(position_group)                     as position_group,
        min(gp)                                 as gp,
        min(prior_gp)                           as prior_gp,
        sum(p)                                  as actual_points,
        sum(p0)                                 as baseline_points,
        sum(p_sus)                              as sustainable_points,
        sum(en)                                 as en_points,
        sum(en0)                                as baseline_en_points,
        sum(d_toi)                              as contrib_toi,
        sum(d_chances)                          as contrib_chances,
        sum(d_finishing)                        as contrib_finishing,
        sum(d_ipp)                              as contrib_ipp,
        sum(own_goals_vs_base)                  as finish_own_goals,
        sum(tm_goals_vs_base)                   as finish_tm_goals,
        sum(luck_own)                           as luck_own,
        sum(luck_ipp)                           as luck_ipp,
        sum(toi_now)                            as toi_per_gp_now,
        sum(toi_base)                           as toi_per_gp_base,
        sum(toi_now) filter (where state = 'pp')    as toi_pp_per_gp_now,
        sum(toi_base) filter (where state = 'pp')   as toi_pp_per_gp_base,
        -- identity checks (tests): factors multiply back to points in every state
        max(abs(p1 - p))                        as max_state_identity_error
    from contributions
    group by 1, 2, 3
),

season_totals as (
    select player_id, season, count(*) as gp_all, sum(points) as points_all
    from {{ ref('fct_skater_game_stats') }}
    where game_type = 2
    group by 1, 2
),

toi_5v5 as (
    select player_id, season, sum(toi_seconds) / 60.0 as toi_5v5_minutes
    from games
    where state = '5v5'
    group by 1, 2
),

split as (
    -- finishing split into his shots / teammates by each part's goals vs the baseline
    -- rate: only when both parts and the total point the same way
    select
        s.*,
        ok.finish_split,
        case when ok.finish_split then s.contrib_finishing
            * coalesce(s.finish_own_goals / nullif(s.finish_own_goals + s.finish_tm_goals, 0), 0.5)
        end                                                     as contrib_finish_own,
        case when ok.finish_split then s.contrib_finishing
            * coalesce(s.finish_tm_goals / nullif(s.finish_own_goals + s.finish_tm_goals, 0), 0.5)
        end                                                     as contrib_finish_tm
    from summed s
    cross join lateral (
        select sign(s.finish_own_goals) * sign(s.finish_tm_goals) >= 0
           and sign(s.finish_own_goals + s.finish_tm_goals) * sign(s.contrib_finishing) >= 0
               as finish_split
    ) ok
)

select
    s.player_id,
    s.season,
    s.baseline_type,
    s.position_group,
    s.gp,
    t.gp_all,
    t.points_all,
    s.prior_gp,
    v.toi_5v5_minutes::float                                            as toi_5v5_minutes,
    s.gp >= {{ var('breakdown_min_gp') }}
        and v.toi_5v5_minutes >= {{ var('breakdown_min_toi_5v5_minutes') }}
        and (s.baseline_type = 'position' or s.prior_gp >= {{ var('breakdown_min_prior_gp') }})
                                                                        as qualifies,
    s.actual_points::float                                              as actual_points,
    s.baseline_points::float                                            as baseline_points,
    s.sustainable_points::float                                         as sustainable_points,
    s.en_points::float                                                  as en_points,
    coalesce(s.baseline_en_points, 0)::float                            as baseline_en_points,
    s.contrib_toi::float                                                as contrib_toi,
    -- minutes per game (all situations, and on the power play): his this season, and
    -- what the baseline assumes (his past for 'normal'; his own for 'position')
    s.toi_per_gp_now::float                                             as toi_per_gp_now,
    s.toi_per_gp_base::float                                            as toi_per_gp_base,
    coalesce(s.toi_pp_per_gp_now, 0)::float                             as toi_pp_per_gp_now,
    coalesce(s.toi_pp_per_gp_base, 0)::float                            as toi_pp_per_gp_base,
    s.contrib_chances::float                                            as contrib_chances,
    s.contrib_finishing::float                                          as contrib_finishing,
    s.finish_split,
    s.contrib_finish_own::float                                         as contrib_finish_own,
    s.contrib_finish_tm::float                                          as contrib_finish_tm,
    s.finish_own_goals::float                                           as finish_own_goals,
    s.finish_tm_goals::float                                            as finish_tm_goals,
    s.contrib_ipp::float                                                as contrib_ipp,
    -- how much of the own-finishing and IPP bars is luck (striped on the share card):
    -- the part beyond the sustainable estimate, pointing the same way as the bar
    -- (with no split, the net finishing bar's luck: his part plus all of teammates')
    case when coalesce(s.contrib_finish_own, s.contrib_finishing) * s.luck_own > 0
         then sign(s.luck_own) * least(abs(s.luck_own), abs(coalesce(s.contrib_finish_own, s.contrib_finishing)))
         else 0
    end::float                                                          as luck_finish_own,
    case when s.contrib_ipp * s.luck_ipp > 0
         then sign(s.luck_ipp) * least(abs(s.luck_ipp), abs(s.contrib_ipp)) else 0
    end::float                                                          as luck_ipp,
    (s.en_points - coalesce(s.baseline_en_points, 0))::float            as contrib_en,
    s.max_state_identity_error::float                                   as max_state_identity_error
from split s
join season_totals t using (player_id, season)
join toi_5v5 v using (player_id, season)
-- 'normal' needs his past seasons; without them only the position comparison exists
where s.baseline_type = 'position' or s.prior_gp > 0
