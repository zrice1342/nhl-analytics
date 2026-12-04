-- The situation model's 5v5 TOI must equal fct_skater_game_on_ice's (same shifts,
-- same segments, computed independently). Any difference is a classification bug.
select
    s.game_id,
    s.player_id,
    s.toi_seconds                       as situation_toi,
    o.toi_5v5_seconds                   as on_ice_toi
from {{ ref('fct_skater_game_situation') }} s
join {{ ref('fct_skater_game_on_ice') }} o
    on o.game_id = s.game_id and o.player_id = s.player_id
where s.situation = '5v5'
  and s.toi_seconds <> o.toi_5v5_seconds
