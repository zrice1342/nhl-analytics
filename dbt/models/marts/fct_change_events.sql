-- What Changed: one row per announced change (feed/detect.py writes feed.change_events
-- after dbt build; this copies it into the marts so the publish step sends it to Neon).
-- Shown in the feed: merged_into is null (no other card for that player that day) and not
-- capped (at most 2 new cards per team per day).
select * from {{ source('feed', 'change_events') }}
