CREATE TABLE IF NOT EXISTS prediction_matches (
  id TEXT PRIMARY KEY,
  tournament_slug TEXT NOT NULL,
  source_match_id TEXT NOT NULL,
  team1 TEXT NOT NULL,
  team2 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming',
  active_innings_number INTEGER NOT NULL DEFAULT 1,
  prediction_overs_limit INTEGER NOT NULL DEFAULT 10,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tournament_slug, source_match_id)
);

CREATE TABLE IF NOT EXISTS prediction_innings (
  id TEXT PRIMARY KEY,
  prediction_match_id TEXT NOT NULL REFERENCES prediction_matches(id) ON DELETE CASCADE,
  batting_team TEXT NOT NULL,
  innings_number INTEGER NOT NULL CHECK (innings_number IN (1, 2)),
  UNIQUE (prediction_match_id, innings_number)
);

CREATE TABLE IF NOT EXISTS prediction_balls (
  id TEXT PRIMARY KEY,
  innings_id TEXT NOT NULL REFERENCES prediction_innings(id) ON DELETE CASCADE,
  over_number INTEGER NOT NULL DEFAULT 0,
  ball_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  actual_outcome TEXT,
  result_type TEXT NOT NULL DEFAULT 'legal',
  is_free_hit BOOLEAN NOT NULL DEFAULT FALSE,
  opened_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  scored_at TIMESTAMPTZ,
  scored_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (innings_id, over_number, ball_number)
);

CREATE TABLE IF NOT EXISTS prediction_points_rules (
  prediction_match_id TEXT NOT NULL REFERENCES prediction_matches(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (prediction_match_id, outcome)
);

CREATE TABLE IF NOT EXISTS prediction_participants (
  prediction_match_id TEXT NOT NULL REFERENCES prediction_matches(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (prediction_match_id, user_id)
);

CREATE TABLE IF NOT EXISTS prediction_picks (
  id TEXT PRIMARY KEY,
  ball_id TEXT NOT NULL REFERENCES prediction_balls(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chosen_outcome TEXT NOT NULL,
  is_correct BOOLEAN,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ball_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_prediction_matches_source ON prediction_matches (tournament_slug, source_match_id);
CREATE INDEX IF NOT EXISTS idx_prediction_innings_match ON prediction_innings (prediction_match_id, innings_number);
CREATE INDEX IF NOT EXISTS idx_prediction_balls_innings ON prediction_balls (innings_id, over_number, ball_number);
CREATE INDEX IF NOT EXISTS idx_prediction_picks_ball ON prediction_picks (ball_id);
CREATE INDEX IF NOT EXISTS idx_prediction_picks_user ON prediction_picks (user_id);
CREATE INDEX IF NOT EXISTS idx_prediction_participants_match ON prediction_participants (prediction_match_id, joined_at DESC);

CREATE OR REPLACE VIEW prediction_match_leaderboard AS
WITH aggregate AS (
  SELECT
    pm.id AS prediction_match_id,
    u.id AS user_id,
    u.name,
    COALESCE(SUM(pp.points_awarded), 0)::int AS points,
    COUNT(*) FILTER (WHERE pp.is_correct = true)::int AS correct_guesses,
    COUNT(*) FILTER (WHERE pp.is_correct IS NOT NULL)::int AS answered_balls,
    MIN(pp.submitted_at) AS first_prediction_at
  FROM prediction_matches pm
  JOIN prediction_innings pi ON pi.prediction_match_id = pm.id
  JOIN prediction_balls pb ON pb.innings_id = pi.id
  JOIN prediction_picks pp ON pp.ball_id = pb.id
  JOIN users u ON u.id = pp.user_id
  GROUP BY pm.id, u.id, u.name
)
SELECT
  prediction_match_id,
  user_id,
  name,
  points,
  correct_guesses,
  answered_balls,
  CASE
    WHEN answered_balls = 0 THEN 0
    ELSE ROUND((correct_guesses::numeric / answered_balls) * 100, 2)
  END AS accuracy,
  RANK() OVER (
    PARTITION BY prediction_match_id
    ORDER BY points DESC,
      correct_guesses DESC,
      CASE WHEN answered_balls = 0 THEN 0 ELSE (correct_guesses::numeric / answered_balls) END DESC,
      first_prediction_at ASC
  ) AS rank
FROM aggregate;
