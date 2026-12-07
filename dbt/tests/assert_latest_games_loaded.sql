-- Freshness: every final regular-season or playoff game the warehouse knows about has made
-- it into the per-game skater table the feed and the breakdown read. If a game is in
-- dim_games (the schedule) but missing here, the nightly job fails instead of publishing
-- a feed that skips it.
select g.game_id, g.game_date
from {{ ref('dim_games') }} g
where not exists (
    select 1 from {{ ref('fct_skater_game_state') }} s where s.game_id = g.game_id
)
