// Plain-language stat definitions shown in tooltips. One place, so every page explains a
// stat the same way. Style: what it measures, then which way is good. Short, no jargon,
// no hedging.

const XG = 'Expected goals (xG): how likely each shot is to score, based on where and how it was taken.'

export const GLOSSARY = {
  // ---- player, season ----
  toiPerGame: 'Average ice time per game.',
  plusMinus: 'Goals for minus goals against while he was on the ice. Power-play goals don’t count. Above 0 is good.',
  pointsPer60: 'Points per 60 minutes of ice time, so players with different minutes compare fairly.',
  ixg: `${XG} This is the total for his own shots: how many good chances he gets.`,
  goalsAboveXg: 'Goals minus expected goals. Above 0 means he scored more than his chances usually would.',
  playerCf: 'With him on the ice at 5-on-5, his team’s share of shot attempts. Over 50% means his team has the puck more.',
  playerXgf: 'With him on the ice at 5-on-5, his team’s share of expected goals. Over 50% means his team gets the better chances.',
  playerCfRel: 'His team’s CF% with him on the ice minus without him. Above 0 means they control the puck more when he plays.',
  playerXgfRel: 'His team’s xGF% with him on the ice minus without him. Above 0 means they get better chances when he plays.',

  // ---- player, streaks ----
  pointStreakiness:
    'How bunched up his point games are compared with the same games in random order. 0 is random, above 2 is clearly streaky, below 0 is steadier than chance. His scoring rate is already accounted for.',
  goalStreakiness:
    'How bunched up his goal games are compared with the same games in random order. 0 is random, above 2 is clearly streaky, below 0 is steadier than chance.',
  pointGamePct: 'Share of his games with at least one point. Higher is better.',
  longestPointStreak: 'Most games in a row with at least one point.',
  longestPointDrought: 'Most games in a row without a point. Shorter is better.',
  currentPointRun: 'His run going into the latest game: a point streak (e.g. 5 straight) or a drought (e.g. 3 without).',
  longestGoalDrought: 'Most games in a row without a goal. Shorter is better.',
  multiPointGames: 'Games with 2 or more points.',

  // ---- goalie, consistency ----
  goalieVolatility:
    'How much his goals against swing from start to start, compared with what the shots he faced would cause by chance. 1.0 is as steady as the shots allow; higher means more boom-or-bust nights. Lower is steadier.',
  gsaxStreakiness:
    'How bunched up his good starts (GSAx above 0) are compared with the same starts in random order. 0 is random, above 2 is clearly streaky, below 0 is steadier than chance.',
  gsaxPerStartSd: 'Typical size of his start-to-start swing in GSAx, in goals. Lower is steadier.',

  // ---- player, single game ----
  shotsOnGoal: 'Shots the goalie had to stop, plus goals.',
  gameToi: 'Ice time in this game.',
  gameCf: 'Share of 5-on-5 shot attempts his team took while he was on the ice.',
  gameXgf: 'Share of 5-on-5 expected goals his team had while he was on the ice.',

  // ---- team ----
  record: 'Wins – losses – overtime/shootout losses.',
  otLosses: 'Losses in overtime or a shootout. They still earn 1 point.',
  pointPct: 'Share of possible points earned (a win is worth 2).',
  goalsFor: 'Goals scored, not counting shootouts.',
  goalsAgainst: 'Goals allowed, not counting shootouts.',
  goalDiff: 'Goals scored minus goals allowed.',
  ppPct: 'How often the power play scores: power-play goals ÷ power plays.',
  pkPct: 'How often the penalty kill stops the other team from scoring on a power play.',
  teamCf: 'Share of 5-on-5 shot attempts. Over 50% means they have the puck more than their opponents.',
  teamXgf: 'Share of 5-on-5 expected goals. Over 50% means they create better chances than they allow.',
  teamGf: 'Share of 5-on-5 goals. Over 50% means they outscore opponents at full strength.',
  pdo: '5-on-5 shooting % plus save %. Average is 100. Far above or below usually means a hot or cold streak.',

  // ---- team, single game ----
  shotsForAgainst: 'Shots on goal for and against.',
  powerPlays: 'Power-play goals / power plays.',
  teamGameCf: 'Share of 5-on-5 shot attempts in this game. Over 50% means they had the puck more.',
  teamGameXgf: 'Share of 5-on-5 expected goals in this game: who had the better chances, whatever the score.',

  // ---- lines and pairs ----
  unitGp: 'Games this group played together.',
  unitToi: 'Minutes this group spent on the ice together in this situation.',
  unitCf: 'With this group on the ice at 5-on-5, their team’s share of shot attempts. Over 50% is good.',
  unitXgf: 'With this group on the ice at 5-on-5, their team’s share of expected goals. Over 50% is good.',
  unitGoals: 'Goals scored – goals allowed with this group on the ice at 5-on-5.',
  unitXgfPer60: 'Expected goals created per 60 minutes together. Higher is better.',
  unitXgaPer60: 'Expected goals allowed per 60 minutes together. Lower is better.',

  // ---- power-play / penalty-kill units ----
  ppUnitGoals: 'Power-play goals scored with this unit on the ice.',
  ppUnitGoalsPer60: 'Power-play goals per 60 minutes together. Higher is better.',
  ppUnitXgfPer60: 'Expected goals created per 60 minutes of power play together. Higher is better.',
  pkUnitGoals: 'Power-play goals allowed with this unit on the ice.',
  pkUnitGoalsPer60: 'Goals allowed per 60 minutes of penalty kill together. Lower is better.',
  pkUnitXgaPer60: 'Expected goals allowed per 60 minutes of penalty kill together. Lower is better.',

  // ---- player, by situation ----
  sit5v5: 'Full strength: 5 skaters a side, both goalies in.',
  sitPp: 'Power play: his team has more skaters because the other team took a penalty.',
  sitPk: 'Penalty kill: his team is short a skater because of its own penalty.',
  sitOther: '4-on-4, 3-on-3 overtime, and time with a goalie pulled for an extra skater.',
  sitToi: 'Total minutes he played in this situation.',
  primaryAssists: 'Primary assists: the last pass before a goal.',
  sitPointsPer60: 'Points per 60 minutes in this situation.',
  sitIxgPer60: 'Expected goals from his own shots per 60 minutes: how often he gets good chances.',
  sitXgf: 'His team’s share of expected goals with him on the ice in this situation. On the power play everyone is well over 50%.',
  onIceXgfPer60: 'Expected goals his team creates per 60 minutes with him on the ice. Higher is better.',
  onIceXgaPer60: 'Expected goals his team allows per 60 minutes with him on the ice. Lower is better.',

  // ---- league comparisons ----
  pkXgaPer60Team: 'Expected goals allowed per 60 minutes of penalty kill. Lower is better.',
  powerPlaysDrawn: 'Power plays the team got from opponents’ penalties.',
  timesShorthanded: 'Penalties that put the team down a skater. Fewer is better.',
  vsLeaguePp: 'This unit’s expected goals per 60 compared with the league-average power play.',
  vsLeaguePk: 'Expected goals this unit allows per 60 compared with the league-average penalty kill.',

  // ---- goalies ----
  starts: 'Games he started in net. GP also counts relief appearances.',
  goalieRecord: 'Wins – losses – overtime/shootout losses credited to him.',
  savePct: 'Share of shots on goal he stopped. League average is about .900.',
  gaa: 'Goals allowed per 60 minutes he played. Lower is better.',
  xgaFaced: `${XG} This is the total for the shots he faced: how many goals an average goalie would have allowed.`,
  gsax: 'Goals saved above expected: goals an average goalie would allow on the same shots, minus what he allowed. Above 0 is better than average.',
  gsaxPer60: 'GSAx per 60 minutes played, so starters and backups compare fairly.',
  xgaPer60Goalie: 'Expected goals against per 60 minutes: how much danger he faced. Higher means a tougher workload.',
  savePct5v5: 'Save % at full strength (5-on-5).',
  gsax5v5: 'GSAx at full strength (5-on-5).',
  savePctPk: 'Save % while his team was short-handed.',
  gsaxPk: 'GSAx while his team was short-handed.',
  teamGsax: 'Goals saved above expected by the team’s goalies. Above 0 means they stopped more than an average goalie would on the same shots.',
  gameGsax: 'Expected goals on the shots he faced minus goals he allowed in this game.',
  decision: 'W win, L loss, OTL overtime/shootout loss. Blank: he got no decision.',

  // ---- playmaking ----
  a1: 'Primary assists: the last pass before a goal.',
  a1Per60: 'Primary assists per 60 minutes at 5-on-5.',
  pointsPer60_5v5: 'Points per 60 minutes at 5-on-5, so power-play time doesn’t inflate it.',
  primaryPointsPct: 'Share of his points that are goals or primary assists. High means he drives the scoring himself.',
  ppPointsPer60: 'Points per 60 minutes of power play.',
  onIceXgfPer60_5v5: 'Expected goals his team creates per 60 minutes with him on the ice at 5-on-5. Higher is better.',

  // ---- defence ----
  xgaPer60_5v5: 'Expected goals his team allows per 60 minutes with him on the ice at 5-on-5. Lower is better.',
  xgaPer60Rel: 'His team’s xGA/60 with him on the ice minus without him. Below 0 means the team allows less when he plays.',
  caPer60_5v5: 'Shot attempts against per 60 minutes with him on the ice at 5-on-5. Lower is better.',
  pkToiPerGp: 'Penalty-kill minutes per game. Coaches give PK time to players they trust defensively.',
  penaltiesDrawn: 'Penalties the other team took against him.',
  penaltiesTaken: 'Penalties he took.',
  penaltyDiff: 'Penalties drawn minus taken. Above 0 means he earns his team more power plays than he gives away.',
  blocks: 'Shots he blocked.',
  takeaways: 'Times he took the puck from an opponent.',
  giveaways: 'Times he lost the puck to an opponent. Lower is better.',

  // ---- goalies: danger and consistency ----
  savePctLow: 'Save % on low-danger shots (under 4% chance to score), mostly from far out.',
  savePctMed: 'Save % on medium-danger shots (4–12% chance to score).',
  savePctHigh: 'Save % on high-danger shots (12%+ chance to score): close-in chances and rebounds.',
  gsaxHigh: 'Goals saved above expected on high-danger shots only.',
  qualityStarts: 'Share of his starts with a save % at or above league average: games that gave his team a good chance to win.',
  reallyBadStarts: 'Starts with a save % under .850.',

  // ---- percentiles ----
  percentiles:
    'Where he ranks against players at his position with enough ice time. 90 means better than 90% of them, whichever way the stat runs.',

  // ---- player value (goals above average) ----
  impactTotal: 'Goals above average: how many goals he added (or cost) compared with an average player in the same minutes. The sum of the parts below.',
  impactEvOffence: 'Extra 5-on-5 chances his team creates with him on the ice compared with without him, in goals (shared among the 5 skaters).',
  impactEvDefence: '5-on-5 chances his team avoids allowing with him on the ice compared with without him, in goals (shared among the 5 skaters).',
  impactPp: 'Power-play chances created with him on the ice compared with a league-average power play, in goals.',
  impactPk: 'Penalty-kill chances prevented with him on the ice compared with a league-average penalty kill, in goals.',
  impactFinishing: 'Goals scored minus expected goals on his own shots.',
  impactPenalties: 'Power plays he drew minus power plays he gave away, times what a power play is worth (about 0.19 goals).',

  // ---- scoring breakdown ----
  ptsVsSustainable:
    'Points minus a sustainable pace: his ice time and chances as they are, with finishing and involvement set to what is likely to last. Positive means he is scoring above that pace.',
  bdToi: 'Points from playing more or less than the baseline, at 5v5, on the power play and in other situations. Positive means more ice time.',
  bdChances: 'Points from the rate of expected goals his team creates while he is on the ice. Positive means more chances.',
  bdFinishOwn: 'Points from his own shots going in more or less often than the baseline rate. Positive means better finishing; it rarely lasts a full season.',
  bdFinishTm: 'Points from teammates’ shots going in more or less often while he is on the ice. Positive means hot teammates; this is mostly luck.',
  bdFinishNet: 'Points from on-ice shots going in more or less often than the baseline rate. Positive means better finishing; hover for his shots vs his teammates’.',
  bdIpp: 'Points from his share of the goals scored while he is on the ice (IPP). Positive means he gets a point on more of them.',
  bdEmptyNet: 'Empty-net points compared with the baseline, kept out of the other bars.',
  bdSustainable: 'Sustainable pace: his ice time and chances as they are, teammates finishing at the league rate, and his finishing and IPP regressed toward what is typical.',

  // ---- usage ----
  ozFaceoffPct:
    'Share of his 5-on-5 offensive- and defensive-zone faceoffs that were in the offensive zone. Over 50% means more attacking starts.',
  qot: 'Quality of teammates: the average xGF% of the players on the ice with him. Higher means he plays with better players.',
  qoc: 'Quality of competition: the average xGF% of the opponents on the ice against him. Higher means tougher opponents.',

  // ---- with or without you ----
  wowyTogether: 'Share of 5-on-5 expected goals while both were on the ice. Higher is better.',
  wowyPlayerApart:
    'This player’s xGF% on shifts without this teammate. The small number is the change from playing together: red means he does worse without them.',
  wowyTeammateApart:
    'The teammate’s xGF% on shifts without this player. The small number is the change from playing together: red means the teammate does worse without him, so he is lifting them.',

  // ---- team goal differential breakdown ----
  gdXg5v5: 'Expected goals for minus against at 5-on-5: how well they played at full strength.',
  gdXgSpecial: 'Expected goals for minus against on power plays and penalty kills.',
  gdXgOther: 'Expected goals for minus against at 4-on-4, 3-on-3 overtime and with a goalie pulled.',
  gdFinishing: 'Goals scored minus expected goals on their shots.',
  gdGoaltending: 'Goals saved above expected by their goalies (GSAx).',
  gdEmptyNet: 'Empty-net goals scored minus empty-net goals allowed.',
  gdUnexplained: 'Goals no shot explains, like own goals. Usually 0.',
  svaXgf: 'xGF% adjusted for score and home ice. Trailing teams push and get more shots; this evens that out.',
} as const
