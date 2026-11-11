-- Follow up the first code schema without changing any existing account/code.
-- Nullable columns allow recovery of early accounts whose bearer was derived
-- from their code. The authenticated handler backfills those tokens lazily.
ALTER TABLE player_accounts ADD COLUMN two_token TEXT;
ALTER TABLE player_accounts ADD COLUMN three_token TEXT;

CREATE TRIGGER IF NOT EXISTS retired_players_insert BEFORE INSERT ON players
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_players_update BEFORE UPDATE ON players
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.id) AND (NEW.best_score>0 OR NEW.highest_tile>2)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_bottle_scores_insert BEFORE INSERT ON bottle_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_bottle_scores_update BEFORE UPDATE ON bottle_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_flask_current_scores_insert BEFORE INSERT ON flask_current_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_flask_current_scores_update BEFORE UPDATE ON flask_current_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_flask_record_corrections_insert BEFORE INSERT ON flask_record_corrections
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_flask_record_corrections_update BEFORE UPDATE ON flask_record_corrections
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_water_conical_current_scores_insert BEFORE INSERT ON water_conical_current_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_water_conical_current_scores_update BEFORE UPDATE ON water_conical_current_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_three_v2_players_insert BEFORE INSERT ON three_v2_players
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='three' AND player_id=NEW.id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_three_v2_players_update BEFORE UPDATE ON three_v2_players
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='three' AND player_id=NEW.id) AND (NEW.best_score>0 OR NEW.highest_tile>1)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_three_v2_bottle_scores_insert BEFORE INSERT ON three_v2_bottle_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='three' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_three_v2_bottle_scores_update BEFORE UPDATE ON three_v2_bottle_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='three' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_three_v2_flask_current_scores_insert BEFORE INSERT ON three_v2_flask_current_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='three' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_three_v2_flask_current_scores_update BEFORE UPDATE ON three_v2_flask_current_scores
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='three' AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_milestone_insert BEFORE INSERT ON milestone_runs
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode=NEW.merge_mode AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER IF NOT EXISTS retired_milestone_update BEFORE UPDATE ON milestone_runs
WHEN EXISTS(SELECT 1 FROM retired_players WHERE merge_mode=NEW.merge_mode AND player_id=NEW.player_id)
BEGIN SELECT RAISE(IGNORE); END;
