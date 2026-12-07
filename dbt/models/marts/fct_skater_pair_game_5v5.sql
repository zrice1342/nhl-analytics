-- 5v5 time each pair of same-position teammates shared in each game (forward with
-- forward, defenceman with defenceman): what "linemates" means for the What Changed
-- feed, which compares a player's top partners over his last 5 games with the 10
-- before. Warehouse only (not published): ~1M rows the API never reads.
-- Pairs are summed first and positions joined after: joining on every unnested interval
-- row instead takes over 10 minutes.
with intervals as (
    select i.game_id, i.team_id, i.duration_seconds, i.skater_ids
    from {{ ref('fct_on_ice_intervals') }} i
    where i.situation = '5v5'
),

pairs as (
    select iv.game_id, iv.team_id, a.player_id, b.teammate_id, sum(iv.duration_seconds) as toi_seconds
    from intervals iv
    cross join lateral unnest(iv.skater_ids) as a(player_id)
    cross join lateral unnest(iv.skater_ids) as b(teammate_id)
    where a.player_id <> b.teammate_id
    group by 1, 2, 3, 4
),

positions as (
    select game_id, player_id, is_forward
    from {{ ref('fct_skater_game_stats') }}
)

select
    p.game_id,
    p.team_id,
    p.player_id,
    p.teammate_id,
    pa.is_forward,
    p.toi_seconds::int                  as toi_seconds
from pairs p
join positions pa on pa.game_id = p.game_id and pa.player_id = p.player_id
join positions pb on pb.game_id = p.game_id and pb.player_id = p.teammate_id
where pa.is_forward = pb.is_forward
