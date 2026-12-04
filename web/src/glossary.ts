// Plain-language stat definitions shown in tooltips. One place, so every page explains a
// stat the same way. Style: what it measures, then how to read it; no jargon.

const XG = 'Expected goals (xG) rate how likely each shot is to score, based on where it was taken and the shot type.'

export const GLOSSARY = {
  // ---- player, season ----
  toiPerGame: 'Average ice time per game.',
  pointsPer60: 'Points per 60 minutes of ice time. A fair way to compare players who get different minutes.',
  ixg: `${XG} This is the total for his own shots: how many good chances he gets.`,
  goalsAboveXg:
    'Goals minus expected goals. Above 0 means he scored more than his chances usually would. Can be skill or a hot streak.',
  playerCf:
    'With him on the ice at 5-on-5, the share of shot attempts his team takes. Over 50% means his team has the puck more.',
  playerXgf:
    'With him on the ice at 5-on-5, his team’s share of expected goals. Over 50% means his team gets the better chances.',
  playerCfRel: 'How much more (+) or less (−) his team out-shoots opponents with him on the ice than without him.',
  playerXgfRel:
    'How much better (+) or worse (−) his team’s chances are with him on the ice than without him. Shows his impact beyond his teammates.',

  // ---- player, single game ----
  shotsOnGoal: 'Shots the goalie had to stop, plus goals.',
  gameToi: 'Ice time in this game.',
  gameCf: 'Share of 5-on-5 shot attempts his team took while he was on the ice. One game is a small sample.',
  gameXgf: 'Share of 5-on-5 scoring chances (expected goals) his team had while he was on the ice. One game is a small sample.',

  // ---- team ----
  record: 'Wins – losses – overtime/shootout losses.',
  otLosses: 'Losses in overtime or a shootout. They still earn 1 point.',
  pointPct: 'Share of possible points earned (a win is worth 2). Fairer than points when teams have played different numbers of games.',
  goalsFor: 'Goals scored. Shootout goals don’t count, same as NHL.com.',
  goalsAgainst: 'Goals allowed. Shootout goals don’t count.',
  goalDiff: 'Goals scored minus goals allowed.',
  ppPct: 'How often the power play scores: power-play goals ÷ power plays.',
  pkPct: 'How often the penalty kill stops the other team from scoring on a power play.',
  teamCf: 'Share of 5-on-5 shot attempts. Over 50% means they have the puck more than their opponents.',
  teamXgf:
    'Share of 5-on-5 expected goals. Over 50% means they create better chances than they allow. The best single sign of how well a team plays.',
  teamGf: 'Share of actual 5-on-5 goals. Much higher than xGF% often means good luck; lower means bad luck.',
  pdo: '5-on-5 shooting % plus save %. League average is 100. Teams far above or below usually drift back toward it: it’s mostly luck.',
  teamToi5v5: 'Average time per game at 5-on-5 (no penalties).',

  // ---- team, single game ----
  shotsForAgainst: 'Shots on goal for and against.',
  powerPlays: 'Power-play goals / power plays.',
  teamGameCf: 'Share of 5-on-5 shot attempts in this game. Over 50% means they had the puck more.',
  teamGameXgf: 'Share of 5-on-5 scoring chances (expected goals) in this game: who played better, whatever the score.',

  // ---- lines and pairs ----
  unitGp: 'Games this group played together.',
  unitToi: 'Minutes this group spent on the ice together in this situation.',
  unitCf: 'With this group on the ice at 5-on-5, the share of shot attempts their team takes. Over 50% is good.',
  unitXgf: 'With this group on the ice at 5-on-5, their team’s share of expected goals. Over 50% means better chances than they allow.',
  unitGoals: 'Goals scored – goals allowed with this group on the ice at 5-on-5.',
  unitXgfPer60: 'Expected goals created per 60 minutes together. Higher means more dangerous chances.',
  unitXgaPer60: 'Expected goals allowed per 60 minutes together. Lower means better defence.',

  // ---- power-play / penalty-kill units ----
  ppUnitGoals: 'Power-play goals scored with this unit on the ice.',
  ppUnitGoalsPer60: 'Power-play goals per 60 minutes together. Goals are rare, so this jumps around more than xGF/60.',
  ppUnitXgfPer60: 'Expected goals created per 60 minutes of power play together. The best single measure of a power-play unit.',
  pkUnitGoals: 'Power-play goals allowed with this unit on the ice.',
  pkUnitGoalsPer60: 'Goals allowed per 60 minutes of penalty kill together. Lower is better, but jumpy: goals are rare.',
  pkUnitXgaPer60: 'Expected goals allowed per 60 minutes of penalty kill together. Lower is better. The best single measure of a PK unit.',

  // ---- player, by situation ----
  sit5v5: 'Full strength: 5 skaters a side, both goalies in. Most of the game.',
  sitPp: 'Power play: his team has more skaters because the other team took a penalty.',
  sitPk: 'Penalty kill: his team is short a skater because of its own penalty.',
  sitOther: '4-on-4, 3-on-3 overtime, and time with a goalie pulled for an extra skater.',
  sitToi: 'Total minutes he played in this situation.',
  primaryAssists:
    'Primary assists: the last pass before a goal. A better sign of playmaking than second assists, which are often luck.',
  sitPointsPer60: 'Points per 60 minutes in this situation. Compares players fairly even if one gets more power-play time.',
  sitIxgPer60: 'Expected goals from his own shots per 60 minutes: how often he gets good scoring chances.',
  sitXgf:
    'His team’s share of expected goals with him on the ice in this situation. Power-play numbers are always high, so compare players within the same row.',
  onIceXgfPer60: 'Expected goals his team creates per 60 minutes with him on the ice. Higher is better.',
  onIceXgaPer60:
    'Expected goals his team allows per 60 minutes with him on the ice. Lower is better: the simplest good defensive number.',

  // ---- league comparisons ----
  pkXgaPer60Team: 'Expected goals allowed per 60 minutes of penalty kill. Lower is better.',
  powerPlaysDrawn: 'Power plays the team got: how often opponents took penalties against them.',
  timesShorthanded: 'Penalties that put the team down a skater. Fewer is better.',
  vsLeaguePp:
    'This unit’s chance creation (xGF/60) compared with the league-average power play. Units with few minutes swing a lot.',
  vsLeaguePk:
    'Chances this unit allows (xGA/60) compared with the league-average penalty kill. Units with few minutes swing a lot.',

  // ---- goalies ----
  starts: 'Games he started in net. GP also counts relief appearances.',
  goalieRecord: 'Wins – losses – overtime/shootout losses credited to him.',
  savePct: 'Share of shots on goal he stopped. League average is about .900.',
  gaa: 'Goals allowed per 60 minutes he played. Depends a lot on the defence in front of him.',
  xgaFaced: `${XG} This is the total for the shots he faced: how many goals an average goalie would have allowed.`,
  gsax:
    'Goals saved above expected: goals an average goalie would allow on the same shots, minus what he allowed. Above 0 is better than average. The best single goalie stat.',
  gsaxPer60: 'GSAx per 60 minutes played. Compares starters and backups fairly.',
  xgaPer60Goalie: 'How dangerous the shots he faced were, per 60 minutes. Higher means a tougher workload.',
  savePct5v5: 'Save % at full strength (5-on-5), where most shots come from.',
  gsax5v5: 'GSAx at full strength (5-on-5).',
  savePctPk: 'Save % while his team was short-handed. Lower than 5-on-5 for everyone: power-play shots are better.',
  gsaxPk: 'GSAx while his team was short-handed.',
  teamGsax:
    'Goals saved above expected by the team’s goalies. Above 0 means the goaltending saved more than an average goalie would have on the same shots.',
  gameGsax: 'Expected goals on the shots he faced minus goals he allowed in this game. One game is a small sample.',
  decision: 'W win, L loss, OTL overtime/shootout loss. Blank: he got no decision.',
} as const
