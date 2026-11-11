CREATE TABLE IF NOT EXISTS lab_scores (
  player_id TEXT NOT NULL REFERENCES players(id),
  bottle_id TEXT NOT NULL CHECK (bottle_id IN ('conical-flask','conical-flask-water')),
  best_score INTEGER NOT NULL DEFAULT 0 CHECK (best_score >= 0),
  highest_tile INTEGER NOT NULL DEFAULT 2,
  best_at INTEGER NOT NULL,
  PRIMARY KEY (player_id,bottle_id)
);
CREATE INDEX IF NOT EXISTS lab_scores_leaders ON lab_scores(bottle_id,best_score DESC,best_at,player_id);
CREATE TRIGGER IF NOT EXISTS lab_scores_retired_insert BEFORE INSERT ON lab_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS lab_scores_retired_update BEFORE UPDATE ON lab_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;
