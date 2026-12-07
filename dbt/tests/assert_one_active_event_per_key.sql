-- Uniqueness: a change (entity + type + direction) is announced once and then stays
-- active; at most one active event per key.
select entity_type, entity_id, change_type, direction, count(*) as active
from {{ ref('fct_change_events') }}
where state = 'active'
group by 1, 2, 3, 4
having count(*) > 1
