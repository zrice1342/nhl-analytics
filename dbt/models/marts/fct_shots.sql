with games as (
    select game_id, season, game_type, game_date, home_team_id, away_team_id
    from {{ ref('stg_games') }}
    where game_type in (2, 3)
      and game_state in ('FINAL', 'OFF')  -- FINAL: up ~5 min after the horn; corrections arrive by re-fetch
),

sequenced as (
    -- lag over ALL events (before filtering to shots), so "previous event"
    -- includes faceoffs, hits, stoppages -- not just the previous shot
    select
        p.*,
        p.period_seconds - lag(p.period_seconds) over w     as seconds_since_prev_event,
        lag(p.event_type)    over w                          as prev_event_type,
        lag(p.event_team_id) over w                          as prev_event_team_id,
        -- where the previous event happened (rink coordinates, flipped below)
        lag(p.x_coord)       over w                          as prev_x_coord,
        lag(p.y_coord)       over w                          as prev_y_coord
    from {{ ref('stg_plays') }} p
    window w as (partition by p.game_id, p.period order by p.period_seconds, p.sort_order)
),

attempts as (
    select
        p.*,
        g.season,
        g.game_type,
        g.game_date,
        p.event_team_id = g.home_team_id                            as is_home,
        case when p.event_team_id = g.home_team_id
             then g.away_team_id else g.home_team_id end            as defending_team_id,
        -- the score before this attempt (every goal outside the shootout is an attempt
        -- row here, so counting the earlier goal rows gives it)
        coalesce(count(*) filter (where p.event_type = 'goal' and p.event_team_id = g.home_team_id)
            over score_w, 0)                                        as home_goals_before,
        coalesce(count(*) filter (where p.event_type = 'goal' and p.event_team_id = g.away_team_id)
            over score_w, 0)                                        as away_goals_before
    from sequenced p
    join games g on g.game_id = p.game_id
    where p.event_type in ('goal', 'shot-on-goal', 'missed-shot', 'blocked-shot')
      and p.period_type <> 'SO'
      -- a shot that hits the shooter's own teammate (~9% of blocked-shot events) was
      -- never blocked by the opponent; NHL.com's shot attempts (SAT) leave it out too
      -- (on-ice CF% for full-coverage regulars: mean gap 0.43 -> 0.28 pts with it out)
      and p.miss_reason is distinct from 'teammate-blocked'
    window score_w as (
        partition by p.game_id order by p.sort_order
        rows between unbounded preceding and 1 preceding
    )
),

oriented as (
    select
        *,
        -- flip to shooter's perspective (situation_code is away/home order)
        case when is_home then home_skaters       else away_skaters       end as shooter_skaters,
        case when is_home then away_skaters       else home_skaters       end as defender_skaters,
        case when is_home then home_goalie_in_net else away_goalie_in_net end as shooter_goalie_in_net,
        case when is_home then away_goalie_in_net else home_goalie_in_net end as defender_goalie_in_net,

        -- true when this shot is already aimed at the +89 net
        (is_home and home_team_defending_side = 'left')
            or (not is_home and home_team_defending_side = 'right')       as attacking_right,

        event_type = 'blocked-shot'                                       as is_blocked
    from attempts
),

normalized as (
    select
        *,
        case when is_blocked then null
             when attacking_right then x_coord else -x_coord end          as x_norm,
        case when is_blocked then null
             when attacking_right then y_coord else -y_coord end          as y_norm,
        -- the previous event in the same frame: the same period, so the same ends
        case when attacking_right then prev_x_coord else -prev_x_coord end as prev_x_norm,
        case when attacking_right then prev_y_coord else -prev_y_coord end as prev_y_norm,
        case when is_home then home_goals_before - away_goals_before
             else away_goals_before - home_goals_before end              as score_diff
    from oriented
)

select
    game_id,
    event_id,
    season,
    game_type,
    game_date,
    period,
    period_seconds,
    event_team_id                                                   as shooting_team_id,
    defending_team_id,
    is_home,
    shooter_player_id,
    goalie_in_net_id,
    event_type,
    shot_type,
    miss_reason,

    -- outcome flags
    event_type = 'goal'                                             as is_goal,
    event_type in ('goal', 'shot-on-goal')                          as is_on_goal,
    is_blocked,
    not is_blocked                                                  as is_fenwick,
    -- sequence features
    seconds_since_prev_event,
    prev_event_type,
    case
        when prev_event_team_id = event_team_id
         and prev_event_type in ('shot-on-goal', 'missed-shot', 'blocked-shot')
         and seconds_since_prev_event <= 1                              then 'quick'
        when prev_event_team_id = event_team_id
         and prev_event_type = 'shot-on-goal'
         and seconds_since_prev_event between 2 and 3                   then 'rebound'
        when prev_event_team_id = event_team_id
         and prev_event_type in ('missed-shot', 'blocked-shot')
         and seconds_since_prev_event between 2 and 3                   then 'second_chance'
        else 'none'
    end                                                                 as rebound_type,



    -- strength from shooter's perspective
    shooter_skaters,
    defender_skaters,
    shooter_skaters || 'v' || defender_skaters                      as strength_label,
    case
        when defender_goalie_in_net = 0          then 'empty_net'
        when shooter_goalie_in_net = 0           then 'extra_attacker'
        when shooter_skaters = defender_skaters  then 'even'
        when shooter_skaters > defender_skaters  then 'pp'
        else 'sh'
    end                                                             as strength_state,
    shooter_skaters = 5 and defender_skaters = 5
        and shooter_goalie_in_net = 1 and defender_goalie_in_net = 1 as is_5v5,
    shooter_goalie_in_net,
    defender_goalie_in_net,
    {{ team_situation('shooter_skaters', 'defender_skaters', 'shooter_goalie_in_net', 'defender_goalie_in_net') }}
                                                                    as shooter_situation,

    -- location (null for blocked shots: coords are the block, not the shot)
    x_norm,
    y_norm,
    sqrt(power(89 - x_norm, 2) + power(y_norm, 2))                  as shot_distance_ft,
    degrees(atan2(abs(y_norm), 89 - x_norm))                        as shot_angle_deg,

    -- pre-shot movement (from the previous event of any kind, same period)
    -- score from the shooting team's side before this attempt: +1 = leading by one
    score_diff,
    prev_event_team_id = event_team_id                              as prev_event_same_team,
    prev_x_norm,
    prev_y_norm,
    sqrt(power(89 - prev_x_norm, 2) + power(prev_y_norm, 2))        as prev_event_distance_ft,
    -- how far the play moved to the shot, and how fast (a rush, a cross-ice pass)
    sqrt(power(x_norm - prev_x_norm, 2) + power(y_norm - prev_y_norm, 2)) as distance_from_prev_ft,
    sqrt(power(x_norm - prev_x_norm, 2) + power(y_norm - prev_y_norm, 2))
        / greatest(seconds_since_prev_event, 1)                     as speed_from_prev_ft_s,
    -- east-west: how far across the ice the puck moved since the previous event
    abs(y_norm - prev_y_norm)                                       as lateral_movement_ft,
    -- on a rebound or quick follow-up shot: how far the angle to the net swung (the
    -- goalie has to move across); null when the previous event wasn't the team's shot
    case
        when prev_event_team_id = event_team_id
         and prev_event_type in ('shot-on-goal', 'missed-shot', 'blocked-shot')
         and seconds_since_prev_event <= 3
        then abs(degrees(atan2(y_norm, 89 - x_norm)) - degrees(atan2(prev_y_norm, 89 - prev_x_norm)))
    end                                                             as rebound_angle_change_deg,

    -- zone from shooter's view; y > 0 is shooter's left (validated: Ovechkin's
    -- one-timer side). Null for blocked shots, which have no shot location.
    case
        when x_norm is null              then null
        when x_norm < 25                 then 'outside_oz'
        when x_norm > 89                 then 'behind_net'
        when x_norm >= 69 and abs(y_norm) <= 9 then 'low_slot'
        when x_norm >= 54 and abs(y_norm) <= 9 then 'high_slot'
        when x_norm >= 54 and y_norm > 0 then 'left_circle'
        when x_norm >= 54                then 'right_circle'
        when y_norm > 9                  then 'left_point'
        when y_norm < -9                 then 'right_point'
        else 'center_point'

    end                                                             as shot_zone
from normalized