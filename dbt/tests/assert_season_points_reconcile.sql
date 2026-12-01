select 'points' as metric, a.total as season_total, g.total as game_total
from (select sum(points) as total from {{ ref('agg_skater_season') }}) a
cross join (select sum(points) as total from {{ ref('fct_skater_game_stats') }}) g
where a.total <> g.total
