{#
  Wald-Wolfowitz runs test as a "streakiness" z-score, from a yes/no sequence's counts:
  n_yes, n_no (games of each result) and runs (stretches of the same result in a row).
  If the games came in random order, runs would average 1 + 2*n_yes*n_no/n with a known
  variance; fewer runs than that = results come in bunches.

  Returns (expected - actual) / sd: 0 = random, +2 = clearly streaky, negative = steadier
  than chance. Null under 20 games or under 5 of either result: the z-score is a normal
  approximation, and with 2 points in 41 games it says z = 3.5 (1 in 4,000) when shuffling
  his games gives that 1 time in 20.
#}
{% macro runs_test(n_yes, n_no, runs) -%}
    case when ({{ n_yes }}) + ({{ n_no }}) >= 20 and least({{ n_yes }}, {{ n_no }}) >= 5 then
        (
            1 + 2.0 * ({{ n_yes }}) * ({{ n_no }}) / (({{ n_yes }}) + ({{ n_no }}))
            - ({{ runs }})
        ) / sqrt(
            2.0 * ({{ n_yes }}) * ({{ n_no }})
                * (2.0 * ({{ n_yes }}) * ({{ n_no }}) - ({{ n_yes }}) - ({{ n_no }}))
            / ((({{ n_yes }}) + ({{ n_no }}))::float ^ 2 * (({{ n_yes }}) + ({{ n_no }}) - 1))
        )
    end
{%- endmacro %}
