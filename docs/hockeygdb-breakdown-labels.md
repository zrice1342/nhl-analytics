# Scoring breakdown: better explanations

Instructions for Claude Code. Save in the repo (for example `docs/hockeygdb-breakdown-labels.md`) and start with:
"Read docs/hockeygdb-breakdown-labels.md and do Part 1, then stop."

The scoring breakdown's rows and math stay the same. Part 1 only changes the words, so readers understand each row without hovering. Part 2 is optional and comes later.

## Why it's confusing today (Sebastian Aho's page, Dec 8, 2026)

Aho's panel reads: "10.1 points above his usual pace, 8.6 of them from involvement."

- **Ice time +1.2** reads as 1.2 extra minutes. It's 1.2 points from playing more than usual, and nothing on the row says "pts".
- **Involvement (IPP) +8.6** is jargon. IPP is the share of goals scored while he's on the ice that he gets a point on. The headline leads with this word, and most fans won't know what it means.
- **The only explanations are hover tooltips,** which don't work on phones.

## Part 1: explanation only (do now)

### 1. Add a one-line explanation under every label, always visible

Use smaller grey text (slate-500, 13px on the page). Use "more" or "fewer"/"less" to match the bar's sign.

| Label (keep) | Explanation line |
| --- | --- |
| His 2024–26 pace | What he'd have at his usual scoring rate over these {gp} games. |
| Ice time | Points from playing more than usual. Power-play minutes count the most. |
| Chance creation | Points from his team getting more chances while he's on the ice. |
| Finishing: his shots | Points from his own shots going in more often than expected. |
| Finishing: teammates | Points from linemates' shots going in more often than expected while he's on the ice. |
| Finishing (when shown as one bar) | Points from shots going in more often than expected while he's on the ice, his and his linemates'. |
| Involvement (IPP) | Points from being in on more of the goals scored while he's on the ice. |
| Empty-net points | Points on empty-net goals. |
| Actual points | His points in these {gp} games. |

- Keep the existing tooltips for the extra detail (Finishing's "his shots vs his teammates'" split, for example).
- On touch screens, open the tooltip on tap.

### 2. Put units on every value

Write "+1.2 pts", "−1.2 pts", "+8.6 pts". The baseline and actual rows stay as plain point totals (27.9, 38).

### 3. Make the headline plain

Name the biggest bar in words, never by its label:

| Biggest bar | Headline ending |
| --- | --- |
| Ice time | "...mostly from playing more." |
| Chance creation | "...mostly from his team getting more chances with him on the ice." |
| Finishing: his shots | "...mostly from his own shooting." |
| Finishing: teammates | "...mostly from his linemates' shooting." |
| Involvement (IPP) | "...mostly from being in on more of the goals scored while he's on the ice." |

- When more than half of the biggest bar is striped, add: "That part usually doesn't last."
- For players below pace, swap "above" for "below" and "more" for "fewer" or "less".
- Aho's headline becomes: "10.1 points above his usual pace, mostly from being in on more of the goals scored while he's on the ice. That part usually doesn't last."

### 4. Share cards

Use the same headline wording on the player share cards. Add the explanation lines to the 1080x1350 download only; the 1200x630 card doesn't have room.

### Accept when

- Every row has a visible plain-English line under its label.
- Every contribution value shows "pts".
- No headline uses "involvement", "IPP" or "chance creation" as words.
- Checked at 390px wide.

## Part 2: show the numbers behind each row (optional, later)

Do this only if Part 1 still leaves rows unclear.

- **Before → now numbers:** add them to each explanation line, for example "Ice time: 20:05 a game, was 18:40" or "IPP: in on 86% of goals, was 72%". The breakdown endpoint returns only contributions today, so the API would need the baseline and actual inputs:
  - TOI per game by state
  - on-ice xGF/60
  - IPP
  - G and ixG
  - teammates' on-ice goals and xG
- **Split Ice time** into even-strength minutes and power-play minutes, since a move to PP1 is a story worth showing on its own.
- **Always show Finishing as two bars** when his shots and his teammates' shots go in opposite directions. Aho's net −1.2 hides his own +4.4 and his teammates' −6.0.
