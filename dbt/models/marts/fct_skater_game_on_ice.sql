with on_ice_5v5 as (
    select
        o.game_id,
        o.player_id,
        o.is_shooting_team,
        s.is_fenwick,
        s.is_goal,
        s.xg
    from {{ ref('fct_shot_on_ice') }} o
    join {{ ref('fct_shots_xg') }} s
        on s.game_id = o.game_id and s.event_id = o.event_id
    where not o.is_goalie
      and s.is_5v5
),

agg as (
    select
        game_id,
        player_id,
        count(*) filter (where is_shooting_team)                      as cf,
        count(*) filter (where not is_shooting_team)                  as ca,
        count(*) filter (where is_shooting_team and is_fenwick)       as ff,
        count(*) filter (where not is_shooting_team and is_fenwick)   as fa,
        count(*) filter (where is_shooting_team and is_goal)          as gf,
        count(*) filter (where not is_shooting_team and is_goal)      as ga,
        sum(xg) filter (where is_shooting_team)                       as xgf,
        sum(xg) filter (where not is_shooting_team)                   as xga
    from on_ice_5v5
    group by 1, 2
),

team_events as (
    -- each 5v5 attempt counted once "for" the shooting team, once "against" the defending team
    select game_id, shooting_team_id  as team_id, true  as is_for, xg
    from {{ ref('fct_shots_xg') }}
    where is_5v5

    union all

    select game_id, defending_team_id as team_id, false as is_for, xg
    from {{ ref('fct_shots_xg') }}
    where is_5v5
),

team_5v5 as (
    select
        game_id,
        team_id,
        count(*) filter (where is_for)      as team_cf,
        count(*) filter (where not is_for)  as team_ca,
        sum(xg)  filter (where is_for)      as team_xgf,
        sum(xg)  filter (where not is_for)  as team_xga
    from team_events
    group by 1, 2
),

toi_5v5 as (
    -- overlap of each shift with each 5v5 segment
    select
        sh.game_id,
        sh.player_id,
        sum(least(sh.end_seconds, seg.end_seconds)
            - greatest(sh.start_seconds, seg.start_seconds))   as toi_5v5_seconds
    from {{ ref('stg_shifts') }} sh
    join {{ ref('fct_situation_segments') }} seg
        on  seg.game_id = sh.game_id
        and seg.period  = sh.period
        and seg.is_5v5
        and seg.start_seconds < sh.end_seconds
        and sh.start_seconds  < seg.end_seconds
    group by 1, 2
)

select
    sk.game_id,
    sk.player_id,
    sk.team_id,
    sk.game_date,
    sk.season,
    sk.game_type,
    sk.position,
    sk.is_forward,
    coalesce(a.cf, 0)           as cf_5v5,
    coalesce(a.ca, 0)           as ca_5v5,
    coalesce(a.ff, 0)           as ff_5v5,
    coalesce(a.fa, 0)           as fa_5v5,
    coalesce(a.gf, 0)           as gf_5v5,
    coalesce(a.ga, 0)           as ga_5v5,
    coalesce(a.xgf, 0)          as xgf_5v5,
    coalesce(a.xga, 0)          as xga_5v5,
    coalesce(t.team_cf, 0)      as team_cf_5v5,
    coalesce(t.team_ca, 0)      as team_ca_5v5,
    coalesce(t.team_xgf, 0)     as team_xgf_5v5,
    coalesce(t.team_xga, 0)     as team_xga_5v5,
    coalesce(toi.toi_5v5_seconds, 0)   as toi_5v5_seconds
from {{ ref('fct_skater_game_stats') }} sk
left join agg a
    on a.game_id = sk.game_id and a.player_id = sk.player_id
left join team_5v5 t
    on t.game_id = sk.game_id and t.team_id = sk.team_id
left join toi_5v5 toi
    on toi.game_id = sk.game_id and toi.player_id = sk.player_id
join {{ ref('dim_games') }} g
    on g.game_id = sk.game_id
where g.has_shift_data

