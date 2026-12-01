{{ config(materialized='table') }}
with latest as (
    select
        game_id,
        payload,
        row_number() over (partition by game_id order by fetched_at desc) as rn
    from {{ source('raw', 'shifts') }}
),

shifts as (
    select l.game_id, s.shift
    from latest l
    cross join lateral jsonb_array_elements(l.payload->'data') as s(shift)
    where l.rn = 1
      and (s.shift->>'typeCode')::int = 517   -- 505 = goal events, not shifts
),

parsed as (
    select
        game_id,
        (shift->>'id')::bigint                              as shift_id,
        (shift->>'playerId')::int                           as player_id,
        (shift->>'teamId')::int                             as team_id,
        (shift->>'period')::smallint                        as period,
        (shift->>'shiftNumber')::smallint                   as shift_number,
        split_part(shift->>'startTime', ':', 1)::int * 60
            + split_part(shift->>'startTime', ':', 2)::int  as start_seconds,
        split_part(shift->>'endTime', ':', 1)::int * 60
            + split_part(shift->>'endTime', ':', 2)::int    as end_seconds,
        split_part(shift->>'duration', ':', 1)::int * 60
            + split_part(shift->>'duration', ':', 2)::int   as reported_duration_seconds
    from shifts
),

deduped as (
    select
        *,
        row_number() over (
            partition by game_id, player_id, period, start_seconds, end_seconds
            order by shift_id
        ) as dup_rank
    from parsed
)

select
    game_id,
    shift_id,
    player_id,
    team_id,
    period,
    shift_number,
    start_seconds,
    end_seconds,
    end_seconds - start_seconds                                as duration_seconds,
    reported_duration_seconds,
    (end_seconds - start_seconds) <> reported_duration_seconds as has_duration_mismatch
from deduped
where dup_rank = 1
