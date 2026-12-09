# Share card labels and ice-time logic

Instructions for Claude Code. Save in the repo (for example `docs/hockeygdb-share-cards-and-toi.md`) and start with:
"Read docs/hockeygdb-share-cards-and-toi.md, do Part 1, then stop for review."

Two changes to the scoring breakdown:

1. **Ice-time logic:** how ice time is handled in each baseline mode, on the page and in the API.
2. **Share card labels:** labeling on the player share cards (1080x1350 download and 1200x630 link preview).

Checked on the live site Dec 8, 2026, using Sebastian Aho (8478427).

## Part 1: Ice-time logic

### Why

- **Against the position average, the ice-time bar is noise.** Stars play more than an average forward because they're stars, so the bar just restates that he's good, and it's large for every top player.
- **Against his own normal, the bar is real information, so it stays.**
  - Minutes produce points mechanically.
  - Large changes are usually role changes, like a promotion to PP1, an injury to a linemate or a new coach.
  - It's the most repeatable bar, and the sustainable pace already counts it that way.
  - For stars it's small: +1.2 for Aho, +4.3 for McDavid.

### "Vs his normal" (default): no change to the math

Keep the ice-time bar as it is.

### "Vs position avg": fold ice time into the baseline

The baseline becomes "an average forward's or defenceman's scoring rates at his minutes". The ice-time bar goes away, and the other bars show only rate differences.

For each game state s (5v5, PP, other), with TOI_s in minutes:

```
baseline_s = TOI_now_s / 60 × xGF60_pos_s × (GF/xGF)_pos_s × IPP_pos_s
actual_s   = TOI_now_s / 60 × xGF60_now_s × (GF/xGF)_now_s × IPP_now_s
```

Both use this season's minutes, so the ice-time term cancels. Run the same LMDI on the three remaining factors per state (chances, finishing, IPP), then sum across states. Empty-net points stay a separate bar.

### Page labels in position mode

- **Baseline label:** "Average {forward/defenceman} at his minutes". Its explanation: "What a typical {forward/defenceman} would score in his {toi_now} a game over {gp} games."
- **No ice-time row.**
- **Headline:** "{d} points above an average {forward/defenceman} at his minutes, mostly from ..." (same plain endings as today).

### API

- In position mode, return `contrib_toi` as 0.
- In both modes, add `toi_per_gp_now` and `toi_per_gp_base` (all situations, plus a PP value), so the baseline and ice-time rows can show minutes.

### Tests

- For every qualifying player, baseline + all bars = actual points within 0.05, in both modes.
- Position mode never returns a nonzero ice-time contribution.

## Part 2: Share card labels

The player share cards use "vs his normal", so they keep the ice-time bar. The plain headlines and "pts" on every value are already live and stay.

### Remove the explanation lines from the 1080x1350 card

- **Too small:** they render at about 19px on the 1080px canvas. A feed shows the card around 360px wide, so they end up near 6px and can't be read on a phone.
- **Repetitive:** they restate the value ("1.2 more points than usual..." next to "+1.2 pts").
- **Cramped:** they squeeze the bars into a narrow middle column.

### Use plain labels on both cards

| Page label | Card label |
| --- | --- |
| His 2024–26 pace | His normal pace |
| Ice time | Playing time |
| Chance creation | Team chances with him on |
| Finishing | Shooting with him on |
| Finishing: his shots (when split) | His own shooting |
| Finishing: teammates (when split) | Linemates' shooting |
| Involvement (IPP) | In on more goals |
| Empty-net points | Empty-net points |
| Actual points | Actual points |

- On a below-pace player, "In on more goals" reads "In on fewer goals".
- The page keeps its own labels and tap or hover explanations, for people who click through.

### Layout on the 1080x1350 card

- With the lines gone, widen the bar area.
- Labels at 30px or more, and nothing on the card under 26px.
- Keep the 1200x630 card's layout. Only its labels change.

### Accept when

- Open the 1080x1350 card scaled to 360px wide: every word is readable, and no bar is shorter than 8px unless its value rounds to 0.
- Both cards use the labels in the table above.
- Regenerate and compare three players: Aho (biggest bar is IPP, mostly luck), McDavid, and one player below pace.
