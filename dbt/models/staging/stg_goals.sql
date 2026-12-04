with goals as (
    select
        b.game_id,
        b.game,
        gl.goal,
        gl.goal_number
    from {{ ref('base_score_games') }} b
    cross join lateral jsonb_array_elements(b.game->'goals') with ordinality as gl(goal, goal_number)
),

parsed as (
    select
        game_id,
        goal_number::smallint                                         as goal_number,
        (goal->'periodDescriptor'->>'number')::smallint                as period,
        goal->'periodDescriptor'->>'periodType'                        as period_type,
        split_part(goal->>'timeInPeriod', ':', 1)::int * 60
            + split_part(goal->>'timeInPeriod', ':', 2)::int           as period_seconds,
        case
            when goal->>'teamAbbrev' = game->'homeTeam'->>'abbrev' then {{ franchise_team_id("(game->'homeTeam'->>'id')::int") }}
            when goal->>'teamAbbrev' = game->'awayTeam'->>'abbrev' then {{ franchise_team_id("(game->'awayTeam'->>'id')::int") }}
        end                                                            as team_id,
        (goal->>'playerId')::int                                       as scorer_player_id,
        goal->'name'->>'default'                                       as scorer_name,
        (goal->'assists'->0->>'playerId')::int                         as primary_assist_player_id,
        (goal->'assists'->1->>'playerId')::int                         as secondary_assist_player_id,
        goal->>'strength'                                              as strength,
        goal->>'goalModifier'                                          as goal_modifier,
        (goal->>'homeScore')::smallint                                 as home_score_after,
        (goal->>'awayScore')::smallint                                 as away_score_after
    from goals
)

select
    *,
    (period - 1) * 1200 + period_seconds                               as game_seconds,
    period_type = 'SO'                                                 as is_shootout,
    goal_modifier in ('empty-net', 'own-goal-empty-net', 'awarded-empty-net') as is_empty_net,
    goal_modifier in ('own-goal', 'own-goal-empty-net')                as is_own_goal
from parsed
