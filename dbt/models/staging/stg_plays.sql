{{ config(materialized='table') }}
with plays as (
    select
        b.game_id,
        p.play,
        p.play->'details' as d
    from {{ ref('base_play_by_play') }} b
    cross join lateral jsonb_array_elements(b.payload->'plays') as p(play)
),

parsed as (
select
    -- grain / ordering
    game_id,
    (play->>'eventId')::int                              as event_id,
    (play->>'sortOrder')::int                            as sort_order,
    play->>'typeDescKey'                                 as event_type,
    (play->>'typeCode')::smallint                        as event_type_code,

    -- clock
    (play->'periodDescriptor'->>'number')::smallint      as period,
    play->'periodDescriptor'->>'periodType'              as period_type,
    split_part(play->>'timeInPeriod', ':', 1)::int * 60
        + split_part(play->>'timeInPeriod', ':', 2)::int as period_seconds,

    play->>'situationCode'                               as raw_situation_code,
    -- a penalty shot is coded as the shooter alone vs the goalie (1010 / 0101); the
    -- shootout uses the same codes but is its own period type
    play->>'situationCode' in ('1010', '0101')
        and play->'periodDescriptor'->>'periodType' <> 'SO' as is_penalty_shot,
    play->>'homeTeamDefendingSide'                       as home_team_defending_side,

    -- location
    -- NOTE: for blocked shots, event_team_id is the SHOOTING team but
    -- zone_code is from the BLOCKING team's perspective.
    {{ franchise_team_id("(d->>'eventOwnerTeamId')::int") }} as event_team_id,
    (d->>'xCoord')::smallint                             as x_coord,
    (d->>'yCoord')::smallint                             as y_coord,
    d->>'zoneCode'                                       as zone_code,

    -- shots / goals
    d->>'shotType'                                       as shot_type,
    coalesce(d->>'shootingPlayerId',
             d->>'scoringPlayerId')::int                 as shooter_player_id,
    (d->>'goalieInNetId')::int                           as goalie_in_net_id,
    (d->>'blockingPlayerId')::int                        as blocker_player_id,
    (d->>'assist1PlayerId')::int                         as primary_assist_player_id,
    (d->>'assist2PlayerId')::int                         as secondary_assist_player_id,
    d->>'reason'                                         as miss_reason,

    -- faceoffs (event_team_id = winning team)
    (d->>'winningPlayerId')::int                         as faceoff_winner_player_id,
    (d->>'losingPlayerId')::int                          as faceoff_loser_player_id,

    -- hits (event_team_id = hitting team)
    (d->>'hittingPlayerId')::int                         as hitter_player_id,
    (d->>'hitteePlayerId')::int                          as hittee_player_id,

    -- giveaways / takeaways
    (d->>'playerId')::int                                as player_id,

    -- penalties (event_team_id = penalized team)
    (d->>'committedByPlayerId')::int                     as penalty_committed_by_player_id,
    (d->>'drawnByPlayerId')::int                         as penalty_drawn_by_player_id,
    (d->>'servedByPlayerId')::int                        as penalty_served_by_player_id,
    d->>'descKey'                                        as penalty_type,
    (d->>'duration')::smallint                           as penalty_minutes
from plays
),

grouped as (
    -- each regular event starts a group; penalty-shot events join the group of the
    -- regular event before them
    select
        *,
        count(*) filter (where not is_penalty_shot)
            over (partition by game_id order by sort_order) as situation_group
    from parsed
),

situated as (
    -- A penalty shot counts at the strength the game was being played at (the NHL
    -- labels a penalty-shot goal on a power play as a PP goal), so it takes the
    -- situation of the last regular event instead of its own 1-on-0 code.
    select
        *,
        first_value(raw_situation_code)
            over (partition by game_id, situation_group order by sort_order) as situation_code
    from grouped
)

select
    *,
    -- situation: [away goalie][away skaters][home skaters][home goalie]
    substr(situation_code, 1, 1)::smallint               as away_goalie_in_net,
    substr(situation_code, 2, 1)::smallint               as away_skaters,
    substr(situation_code, 3, 1)::smallint               as home_skaters,
    substr(situation_code, 4, 1)::smallint               as home_goalie_in_net
from situated
