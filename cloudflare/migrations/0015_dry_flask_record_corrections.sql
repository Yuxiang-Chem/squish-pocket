-- Corrections are opt-in per player. Keep historical saves separate from the
-- authoritative corrected score so an old Worker cannot restore a stale best.
CREATE TABLE flask_record_corrections (
  player_id TEXT PRIMARY KEY REFERENCES players(id),
  revision INTEGER NOT NULL CHECK (revision > 0),
  best_score INTEGER NOT NULL CHECK (best_score >= 0),
  highest_tile INTEGER NOT NULL DEFAULT 2,
  best_at INTEGER NOT NULL,
  corrected_at INTEGER NOT NULL
);
CREATE VIEW effective_flask_current_scores AS
  SELECT player_id,best_score,highest_tile,best_at FROM flask_current_scores f
    WHERE NOT EXISTS (SELECT 1 FROM flask_record_corrections c WHERE c.player_id=f.player_id)
  UNION ALL
  SELECT player_id,best_score,highest_tile,best_at FROM flask_record_corrections;

CREATE TRIGGER guard_corrected_flask_insert BEFORE INSERT ON bottle_records
WHEN NEW.bottle_id='lab-flask' AND EXISTS (
  SELECT 1 FROM flask_record_corrections WHERE player_id=NEW.player_id AND NEW.score>best_score)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER guard_corrected_flask_update BEFORE UPDATE ON bottle_records
WHEN NEW.bottle_id='lab-flask' AND EXISTS (
  SELECT 1 FROM flask_record_corrections WHERE player_id=NEW.player_id AND NEW.score>best_score)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER first_corrected_flask_record AFTER INSERT ON flask_record_corrections WHEN NEW.best_score>0
BEGIN
  INSERT INTO bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
    WHERE excluded.score>bottle_records.score;
END;
CREATE TRIGGER higher_corrected_flask_record AFTER UPDATE OF best_score ON flask_record_corrections WHEN NEW.best_score>0
BEGIN
  INSERT INTO bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
    WHERE excluded.score>bottle_records.score;
END;
