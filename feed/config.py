"""Every threshold of the What Changed feed, in one place. Change them here, never in
feed/detect.py; rerun `uv run python -m feed.detect --replay` to see what a change does to
the daily card count (the target is roughly 10-20 cards a day)."""

# ---- windows ----
RECENT_GAMES = 10  # "the last 10"
LINES_RECENT = 5  # linemates: last 5 games...
LINES_BEFORE = 10  # ...vs the 10 before
MIN_BASELINE_GP = 10  # a player needs this much season before the recent window
MIN_BASELINE_TOI_5V5_MIN = 100
TEAM_MIN_GAMES_FOR_OWN_BASELINE = 20  # before this, a team is compared with last season

# ---- triggers ----
RARITY_CUTOFF = 95.0  # flag swings at or above this percentile of past 10-game swings
RARITY_LEVELS = (95.0, 99.0, 99.9)  # a change re-announces when it passes the next one
ROLE_TOI_SWING_SECONDS = 120  # 5v5 TOI per game up or down 2:00+
ROLE_TOI_LEVELS = (120, 180, 240)
PP_SHARE_LOW = 0.30  # power-play share from under 30%...
PP_SHARE_HIGH = 0.50  # ...to over 50% (or the reverse)
LINES_MIN_SHARE = 0.25  # a linemate counts when he shares 25%+ of the player's 5v5 time
STREAK_MIN_POINT_STREAK = 7
STREAK_MIN_DROUGHT = 10
STREAK_LEVELS = (7, 10, 15)  # point streak lengths that re-announce
DROUGHT_LEVELS = (10, 15, 20)
STREAK_MIN_POINTS_PER_GP = 0.5  # droughts and streaks only for real scorers
ABSENCE_MIN_GAMES = 3  # missed 3+ straight team games
ABSENCE_MIN_TOI_5V5_MIN = 12.0  # ...for regulars only: depth players sit out all the time
RETRIGGER_GAMES = 5  # an ended change can come back only 5+ games later

# ---- ranking ----
FRESHNESS_HALF_LIFE_DAYS = 3.5  # a card's weight halves every 3.5 days (~gone in a week)
FEED_DAYS = 7  # the feed shows changes announced in the last week
CARD_DAYS = 14  # share images are drawn for changes announced in the last two weeks
TEAM_CARDS_PER_DAY = 2  # at most 2 new cards per team per day (3 gave 40-50 on busy nights)
DISCRETE_BOOST = 1.25  # Role and Lines changes are concrete events: rank them up
TEAM_IMPORTANCE = 1.1
FULL_IMPORTANCE_TOI_5V5_MIN = 15.0  # players at 15+ min of 5v5 a night count fully

# ---- swing reference ----
# players are grouped by position and by 5v5 ice time a night (minutes, lower bounds):
# a 4th-liner's 10-game xGF% swings far more than a top-pair defenceman's
TOI_BANDS = {"F": (0, 11.0, 13.5, 15.5), "D": (0, 14.0, 16.5, 19.0)}
