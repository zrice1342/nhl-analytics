{#
    One id per franchise. The NHL gives a team a new id when it rebrands: the Utah Hockey
    Club (59, 2024-25) became the Utah Mammoth (68) in 2025-26, same franchise and the same
    "UTA". Every team id read from the raw API goes through this, so the team keeps one
    page, one row in search and one season history, under its latest name (see dim_teams).

    Add a pair here when a team rebrands: {old_id: current_id}.
#}
{% macro franchise_team_id(expr) -%}
    {%- set renamed = {59: 68} -%}
    case ({{ expr }})
        {%- for old, new in renamed.items() %} when {{ old }} then {{ new }}{% endfor %}
        else ({{ expr }})
    end
{%- endmacro %}
