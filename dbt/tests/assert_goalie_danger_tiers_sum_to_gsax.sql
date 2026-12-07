-- The goalie share card splits GSAx into low / medium / high-danger shots: the three
-- must add up to his season GSAx.
select player_id, season, game_type, gsax, gsax_low + gsax_med + gsax_high as tiers
from {{ ref('agg_goalie_season') }}
where abs(gsax - (gsax_low + gsax_med + gsax_high)) > 0.01
