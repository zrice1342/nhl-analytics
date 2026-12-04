-- How a skater was used at 5v5, per season: where his faceoffs were (zone starts) and
-- how good the players around him were (quality of teammates / competition).
-- Context for his results: easy minutes (offensive zone, weak opponents) flatter
-- on-ice numbers; hard minutes depress them.
with skaters as (
    select game_id, player_id, team_id, season, game_type
    from {{ ref('fct_skater_game_stats') }}
),

faceoffs as (
    select
        p.game_id,
        p.period,
        p.period_seconds,
        p.event_team_id,            -- the team that won the draw; zone_code is from its side
        p.zone_code
    from {{ ref('stg_plays') }} p
    where p.event_type = 'faceoff'
      and p.situation_code = '1551'   -- 5v5, both goalies in
      and p.zone_code in ('O', 'D', 'N')
),

faceoffs_on_ice as (
    -- on ice at a faceoff: shift started at or before it and hasn't ended
    -- (the same rule as live events in fct_shot_on_ice)
    select
        sh.player_id,
        sk.season,
        sk.game_type,
        case
            when f.zone_code = 'N' then 'N'
            when sh.team_id = f.event_team_id then f.zone_code
            when f.zone_code = 'O' then 'D'
            else 'O'
        end                                                 as zone
    from faceoffs f
    join {{ ref('stg_shifts') }} sh
        on  sh.game_id = f.game_id
        and sh.period  = f.period
        and sh.start_seconds <= f.period_seconds
        and f.period_seconds <  sh.end_seconds
    join skaters sk                                         -- skaters only (drops goalies)
        on sk.game_id = sh.game_id and sk.player_id = sh.player_id
),

zone_starts as (
    select
        player_id, season, game_type,
        count(*) filter (where zone = 'O')                  as oz_faceoffs,
        count(*) filter (where zone = 'D')                  as dz_faceoffs,
        count(*) filter (where zone = 'N')                  as nz_faceoffs
    from faceoffs_on_ice
    group by 1, 2, 3
),

quality as (
    -- each skater's season 5v5 xGF%: the "quality" his teammates and opponents are rated by
    select
        player_id, season, game_type,
        sum(xgf_5v5) / nullif(sum(xgf_5v5) + sum(xga_5v5), 0)   as xgf_pct
    from {{ ref('fct_skater_game_on_ice') }}
    group by 1, 2, 3
),

shot_skaters as materialized (
    -- every 5v5 shot attempt with the skaters on the ice for it.
    -- `materialized` keeps the planner from joining shots to `quality` on season alone
    -- before narrowing to the players on the ice: with three seasons its row estimates
    -- were ~10,000x low and it picked that order (every shot x every player in the
    -- season, ~250M rows; the build went from 5 minutes to 15+ and counting).
    select
        o.game_id,
        o.event_id,
        o.player_id,
        o.is_shooting_team,
        s.season,
        s.game_type
    from {{ ref('fct_shot_on_ice') }} o
    join {{ ref('fct_shots_xg') }} s
        on s.game_id = o.game_id and s.event_id = o.event_id
    where s.is_5v5
      and not o.is_goalie
),

shot_players as (
    -- ...rated by their quality. Weighting by shot attempts is a cheap stand-in for
    -- weighting by shared ice time.
    select ss.*, q.xgf_pct
    from shot_skaters ss
    join quality q
        on q.player_id = ss.player_id and q.season = ss.season and q.game_type = ss.game_type
    where q.xgf_pct is not null
),

rated as (
    -- side totals by window, not self-joins: one pass over ~1M rows
    select
        player_id, season, game_type, xgf_pct,
        sum(xgf_pct) over (partition by game_id, event_id, is_shooting_team)    as own_total,
        count(*)     over (partition by game_id, event_id, is_shooting_team)    as own_n,
        sum(xgf_pct) over (partition by game_id, event_id)                      as all_total,
        count(*)     over (partition by game_id, event_id)                      as all_n
    from shot_players
),

competition as (
    select
        player_id,
        season,
        game_type,
        -- teammates: his side without himself; competition: the other side
        avg((own_total - xgf_pct) / nullif(own_n - 1, 0))                   as qot_xgf_pct,
        avg((all_total - own_total) / nullif(all_n - own_n, 0))             as qoc_xgf_pct
    from rated
    group by 1, 2, 3
)

select
    z.player_id,
    z.season,
    z.game_type,
    z.oz_faceoffs,
    z.dz_faceoffs,
    z.nz_faceoffs,
    -- share of his non-neutral 5v5 faceoffs that were in the offensive zone
    (z.oz_faceoffs::float / nullif(z.oz_faceoffs + z.dz_faceoffs, 0))  as oz_faceoff_pct,
    c.qot_xgf_pct::float                                                as qot_xgf_pct,
    c.qoc_xgf_pct::float                                                as qoc_xgf_pct
from zone_starts z
left join competition c
    on c.player_id = z.player_id and c.season = z.season and c.game_type = z.game_type
