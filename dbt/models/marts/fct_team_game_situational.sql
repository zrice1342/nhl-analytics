-- One row per team-game: 5v5 shot/xG counts, time by situation, and power-play
-- opportunities. Built from play-by-play only (no shift data), so it covers every
-- game, including the 57 without NHL shift data. Kept separate from
-- fct_team_game_stats because that model is upstream of the skater marts.
with games as (
    select game_id, season, game_type, home_team_id, away_team_id
    from {{ ref('stg_games') }}
    where game_type in (2, 3)
      and game_state in ('FINAL', 'OFF')  -- FINAL: up ~5 min after the horn; corrections arrive by re-fetch
),

team_games as (
    select game_id, season, game_type, home_team_id as team_id, away_team_id as opponent_team_id, true as is_home
    from games

    union all

    select game_id, season, game_type, away_team_id, home_team_id, false
    from games
),

shots_5v5 as (
    -- each 5v5 attempt counted once "for" the shooting team, once "against" the defending team
    select game_id, shooting_team_id as team_id, true as is_for, is_fenwick, is_on_goal, is_goal, xg
    from {{ ref('fct_shots_xg') }}
    where is_5v5

    union all

    select game_id, defending_team_id, false, is_fenwick, is_on_goal, is_goal, xg
    from {{ ref('fct_shots_xg') }}
    where is_5v5
),

counts_5v5 as (
    select
        game_id,
        team_id,
        count(*) filter (where is_for)                      as cf_5v5,
        count(*) filter (where not is_for)                  as ca_5v5,
        count(*) filter (where is_for and is_fenwick)       as ff_5v5,
        count(*) filter (where not is_for and is_fenwick)   as fa_5v5,
        count(*) filter (where is_for and is_on_goal)       as sf_5v5,
        count(*) filter (where not is_for and is_on_goal)   as sa_5v5,
        count(*) filter (where is_for and is_goal)          as gf_5v5,
        count(*) filter (where not is_for and is_goal)      as ga_5v5,
        coalesce(sum(xg) filter (where is_for), 0)          as xgf_5v5,
        coalesce(sum(xg) filter (where not is_for), 0)      as xga_5v5
    from shots_5v5
    group by 1, 2
),

special_xg as (
    -- power-play shots: xG for the shooting team's PP, against the other team's PK
    select game_id, shooting_team_id as team_id, coalesce(sum(xg), 0) as pp_xgf, 0::float as pk_xga
    from {{ ref('fct_shots_xg') }}
    where shooter_situation = 'pp'
    group by 1, 2

    union all

    select game_id, defending_team_id, 0::float, coalesce(sum(xg), 0)
    from {{ ref('fct_shots_xg') }}
    where shooter_situation = 'pp'
    group by 1, 2
),

special_xg_by_team as (
    select game_id, team_id, sum(pp_xgf) as pp_xgf, sum(pk_xga) as pk_xga
    from special_xg
    group by 1, 2
),

team_segments as (
    -- each situation segment seen from both teams' benches
    select
        s.game_id,
        g.home_team_id                                      as team_id,
        s.duration_seconds,
        s.is_5v5,
        {{ team_situation('s.home_skaters', 's.away_skaters', 's.home_goalie_in_net', 's.away_goalie_in_net') }}
                                                            as situation
    from {{ ref('fct_situation_segments') }} s
    join games g on g.game_id = s.game_id

    union all

    select
        s.game_id,
        g.away_team_id,
        s.duration_seconds,
        s.is_5v5,
        {{ team_situation('s.away_skaters', 's.home_skaters', 's.away_goalie_in_net', 's.home_goalie_in_net') }}
    from {{ ref('fct_situation_segments') }} s
    join games g on g.game_id = s.game_id
),

situation_time as (
    select
        game_id,
        team_id,
        coalesce(sum(duration_seconds) filter (where is_5v5), 0)                                    as toi_5v5_seconds,
        coalesce(sum(duration_seconds) filter (where situation = 'pp'), 0)  as pp_toi_seconds,
        coalesce(sum(duration_seconds) filter (where situation = 'pk'), 0)  as pk_toi_seconds
    from team_segments
    group by 1, 2
),

penalty_moments as (
    -- Power-play opportunities: the API has no "opportunity" event, so count penalties.
    -- At each moment, every penalty one team takes beyond the other's is an opportunity
    -- for the other team (coincidental minors cancel); a double minor counts as two.
    -- Misconducts (10 min) never create a power play and are excluded.
    -- Validated against NHL official 2024-25 regular-season team PP%: 100.3% of the
    -- official opportunity total; per-team PP% error mean 0.10 pts, max 0.35 pts.
    select
        p.game_id,
        p.period,
        p.period_seconds,
        p.event_team_id                                         as penalized_team_id,
        sum(case when p.penalty_minutes = 4 then 2 else 1 end)  as penalties
    from {{ ref('stg_plays') }} p
    join games g on g.game_id = p.game_id
    where p.event_type = 'penalty'
      and p.penalty_minutes in (2, 4, 5)
      and p.period_type <> 'SO'
    group by 1, 2, 3, 4
),

moment_balance as (
    select
        tg.game_id,
        tg.team_id,
        pm.period,
        pm.period_seconds,
        coalesce(sum(pm.penalties) filter (where pm.penalized_team_id = tg.opponent_team_id), 0) as drawn,
        coalesce(sum(pm.penalties) filter (where pm.penalized_team_id = tg.team_id), 0)          as taken
    from penalty_moments pm
    join team_games tg on tg.game_id = pm.game_id
    group by 1, 2, 3, 4
),

opportunities as (
    select game_id, team_id, sum(greatest(drawn - taken, 0)) as pp_opportunities
    from moment_balance
    group by 1, 2
)

select
    tg.game_id,
    tg.season,
    tg.game_type,
    tg.team_id,
    tg.opponent_team_id,
    tg.is_home,
    coalesce(c.cf_5v5, 0)                   as cf_5v5,
    coalesce(c.ca_5v5, 0)                   as ca_5v5,
    coalesce(c.ff_5v5, 0)                   as ff_5v5,
    coalesce(c.fa_5v5, 0)                   as fa_5v5,
    coalesce(c.sf_5v5, 0)                   as sf_5v5,
    coalesce(c.sa_5v5, 0)                   as sa_5v5,
    coalesce(c.gf_5v5, 0)                   as gf_5v5,
    coalesce(c.ga_5v5, 0)                   as ga_5v5,
    coalesce(c.xgf_5v5, 0)                  as xgf_5v5,
    coalesce(c.xga_5v5, 0)                  as xga_5v5,
    coalesce(st.toi_5v5_seconds, 0)         as toi_5v5_seconds,
    coalesce(st.pp_toi_seconds, 0)          as pp_toi_seconds,
    coalesce(st.pk_toi_seconds, 0)          as pk_toi_seconds,
    coalesce(px.pp_xgf, 0)                  as pp_xgf,
    coalesce(px.pk_xga, 0)                  as pk_xga,
    coalesce(o.pp_opportunities, 0)         as pp_opportunities,
    coalesce(oo.pp_opportunities, 0)        as times_shorthanded
from team_games tg
left join counts_5v5 c
    on c.game_id = tg.game_id and c.team_id = tg.team_id
left join situation_time st
    on st.game_id = tg.game_id and st.team_id = tg.team_id
left join special_xg_by_team px
    on px.game_id = tg.game_id and px.team_id = tg.team_id
left join opportunities o
    on o.game_id = tg.game_id and o.team_id = tg.team_id
left join opportunities oo
    on oo.game_id = tg.game_id and oo.team_id = tg.opponent_team_id
