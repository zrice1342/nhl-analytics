{#
  Game situation from one team's side: '5v5', 'pp', 'pk' or 'other'.
  Compares *effective* skaters: an extra attacker for a pulled goalie doesn't count,
  so 6v4 with the goalie pulled is still a power play (5 vs 4), and 6v5 at even
  strength is 'other'. Matches the NHL's own strength labels for power-play goals.
  Goalie arguments are 1 (in net) / 0 (pulled).
#}
{% macro team_situation(own_skaters, opp_skaters, own_goalie_in_net, opp_goalie_in_net) -%}
case
    when {{ own_skaters }} = 5 and {{ opp_skaters }} = 5
         and {{ own_goalie_in_net }} = 1 and {{ opp_goalie_in_net }} = 1 then '5v5'
    when {{ own_skaters }} - (1 - {{ own_goalie_in_net }}) > {{ opp_skaters }} - (1 - {{ opp_goalie_in_net }}) then 'pp'
    when {{ own_skaters }} - (1 - {{ own_goalie_in_net }}) < {{ opp_skaters }} - (1 - {{ opp_goalie_in_net }}) then 'pk'
    else 'other'
end
{%- endmacro %}
