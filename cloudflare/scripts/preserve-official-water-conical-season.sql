-- Preserve the existing official season guards after a bottle-table rebuild.
-- Schema only: no scores, holders, messages or season data are reset.
DROP TRIGGER first_bottle_scores_record;
DROP TRIGGER higher_bottle_scores_record;
CREATE TRIGGER first_bottle_scores_record AFTER INSERT ON bottle_scores WHEN NEW.best_score>0 AND NEW.bottle_id NOT IN ('lab-flask','conical-flask-water')
BEGIN
  INSERT INTO bottle_records(bottle_id,player_id,score) VALUES(NEW.bottle_id,NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score WHERE excluded.score>bottle_records.score;
END;
CREATE TRIGGER higher_bottle_scores_record AFTER UPDATE OF best_score ON bottle_scores WHEN NEW.best_score>0 AND NEW.bottle_id NOT IN ('lab-flask','conical-flask-water')
BEGIN
  INSERT INTO bottle_records(bottle_id,player_id,score) VALUES(NEW.bottle_id,NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score WHERE excluded.score>bottle_records.score;
END;
