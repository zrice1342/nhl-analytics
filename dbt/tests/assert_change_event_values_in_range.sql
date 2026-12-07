-- Every What Changed number must be possible for its metric: shares between 0 and 1,
-- rates and ice time non-negative. Catches one metric's numbers landing in another's
-- event (an xGF/60 of 3.03 printed as "303%" of 5v5 chances).
select event_id, metric, before, after
from {{ ref('fct_change_events') }}
where (metric in ('xgf_pct', 'pp_share', 'starter_share')
       and (before not between 0 and 1 or after not between 0 and 1))
   or (metric in ('xgf60', 'xga60', 'toi5') and (before < 0 or after < 0))
