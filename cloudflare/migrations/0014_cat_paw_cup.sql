-- Add the cat paw cup to both combine modes, including legacy clients.
-- Copy every existing row verbatim; preserve record holders, seasons and messages.
PRAGMA defer_foreign_keys = ON;

DROP TRIGGER first_bottle_scores_record;
DROP TRIGGER higher_bottle_scores_record;
DROP TRIGGER first_current_flask_record;
DROP TRIGGER higher_current_flask_record;
DROP TRIGGER three_first_bottle_scores_record;
DROP TRIGGER three_higher_bottle_scores_record;
DROP TRIGGER three_first_current_flask_record;
DROP TRIGGER three_higher_current_flask_record;
DROP TRIGGER three_v2_first_bottle_scores_record;
DROP TRIGGER three_v2_higher_bottle_scores_record;
DROP TRIGGER three_v2_first_current_flask_record;
DROP TRIGGER three_v2_higher_current_flask_record;
DROP VIEW current_water_conical_bottle_scores;
DROP TRIGGER first_water_conical_record;
DROP TRIGGER higher_water_conical_record;

CREATE TABLE bottle_scores_paw (
  player_id TEXT NOT NULL REFERENCES players(id),
  bottle_id TEXT NOT NULL CHECK (bottle_id IN ('classic','lab-flask','classic-water','lab-flask-water','separating-funnel','conical-flask','separating-funnel-water','conical-flask-water', 'cat-paw-cup')),
  best_score INTEGER NOT NULL DEFAULT 0 CHECK (best_score >= 0),
  highest_tile INTEGER NOT NULL DEFAULT 2,
  best_at INTEGER NOT NULL,
  PRIMARY KEY (player_id,bottle_id)
);
INSERT INTO bottle_scores_paw SELECT * FROM bottle_scores;
DROP TABLE bottle_scores;
ALTER TABLE bottle_scores_paw RENAME TO bottle_scores;

CREATE TABLE bottle_records_paw (
  bottle_id TEXT PRIMARY KEY CHECK (bottle_id IN ('classic','lab-flask','classic-water','lab-flask-water','separating-funnel','conical-flask','separating-funnel-water','conical-flask-water', 'cat-paw-cup')),
  player_id TEXT NOT NULL REFERENCES players(id),
  score INTEGER NOT NULL
);
INSERT INTO bottle_records_paw SELECT * FROM bottle_records;
DROP TABLE bottle_records;
ALTER TABLE bottle_records_paw RENAME TO bottle_records;

CREATE TABLE bottle_messages_paw (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  bottle TEXT NOT NULL CHECK (bottle IN ('classic','lab-flask','classic-water','lab-flask-water','separating-funnel','conical-flask','separating-funnel-water','conical-flask-water', 'cat-paw-cup')),
  day INTEGER NOT NULL,
  score INTEGER NOT NULL,
  message TEXT NOT NULL,
  reply_to TEXT,
  status TEXT NOT NULL DEFAULT 'sending',
  created_at INTEGER NOT NULL,
  UNIQUE(player_id,bottle,day)
);
INSERT INTO bottle_messages_paw SELECT * FROM bottle_messages;
DROP TABLE bottle_messages;
ALTER TABLE bottle_messages_paw RENAME TO bottle_messages;

CREATE TABLE three_bottle_scores_paw (
  player_id TEXT NOT NULL REFERENCES three_players(id),
  bottle_id TEXT NOT NULL CHECK (bottle_id IN ('classic', 'lab-flask', 'classic-water', 'lab-flask-water', 'separating-funnel', 'conical-flask', 'separating-funnel-water', 'conical-flask-water', 'cat-paw-cup')),
  best_score INTEGER NOT NULL DEFAULT 0 CHECK (best_score >= 0),
  highest_tile INTEGER NOT NULL DEFAULT 1,
  best_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, bottle_id)
);
INSERT INTO three_bottle_scores_paw SELECT * FROM three_bottle_scores;
DROP TABLE three_bottle_scores;
ALTER TABLE three_bottle_scores_paw RENAME TO three_bottle_scores;

CREATE TABLE three_bottle_records_paw (
  bottle_id TEXT PRIMARY KEY CHECK (bottle_id IN ('classic', 'lab-flask', 'classic-water', 'lab-flask-water', 'separating-funnel', 'conical-flask', 'separating-funnel-water', 'conical-flask-water', 'cat-paw-cup')),
  player_id TEXT NOT NULL REFERENCES three_players(id),
  score INTEGER NOT NULL
);
INSERT INTO three_bottle_records_paw SELECT * FROM three_bottle_records;
DROP TABLE three_bottle_records;
ALTER TABLE three_bottle_records_paw RENAME TO three_bottle_records;

CREATE TABLE three_bottle_messages_paw (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  bottle TEXT NOT NULL CHECK (bottle IN ('classic', 'lab-flask', 'classic-water', 'lab-flask-water', 'separating-funnel', 'conical-flask', 'separating-funnel-water', 'conical-flask-water', 'cat-paw-cup')),
  day INTEGER NOT NULL,
  score INTEGER NOT NULL,
  message TEXT NOT NULL,
  reply_to TEXT,
  status TEXT NOT NULL DEFAULT 'sending',
  created_at INTEGER NOT NULL,
  UNIQUE(player_id, bottle, day)
);
INSERT INTO three_bottle_messages_paw SELECT * FROM three_bottle_messages;
DROP TABLE three_bottle_messages;
ALTER TABLE three_bottle_messages_paw RENAME TO three_bottle_messages;

CREATE TABLE three_v2_bottle_scores_paw (
  player_id TEXT NOT NULL REFERENCES three_v2_players(id),
  bottle_id TEXT NOT NULL CHECK (bottle_id IN ('classic', 'lab-flask', 'classic-water', 'lab-flask-water', 'separating-funnel', 'conical-flask', 'separating-funnel-water', 'conical-flask-water', 'cat-paw-cup')),
  best_score INTEGER NOT NULL DEFAULT 0 CHECK (best_score >= 0),
  highest_tile INTEGER NOT NULL DEFAULT 1,
  best_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, bottle_id)
);
INSERT INTO three_v2_bottle_scores_paw SELECT * FROM three_v2_bottle_scores;
DROP TABLE three_v2_bottle_scores;
ALTER TABLE three_v2_bottle_scores_paw RENAME TO three_v2_bottle_scores;

CREATE TABLE three_v2_bottle_records_paw (
  bottle_id TEXT PRIMARY KEY CHECK (bottle_id IN ('classic', 'lab-flask', 'classic-water', 'lab-flask-water', 'separating-funnel', 'conical-flask', 'separating-funnel-water', 'conical-flask-water', 'cat-paw-cup')),
  player_id TEXT NOT NULL REFERENCES three_v2_players(id),
  score INTEGER NOT NULL
);
INSERT INTO three_v2_bottle_records_paw SELECT * FROM three_v2_bottle_records;
DROP TABLE three_v2_bottle_records;
ALTER TABLE three_v2_bottle_records_paw RENAME TO three_v2_bottle_records;

CREATE TABLE three_v2_bottle_messages_paw (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  bottle TEXT NOT NULL CHECK (bottle IN ('classic', 'lab-flask', 'classic-water', 'lab-flask-water', 'separating-funnel', 'conical-flask', 'separating-funnel-water', 'conical-flask-water', 'cat-paw-cup')),
  day INTEGER NOT NULL,
  score INTEGER NOT NULL,
  message TEXT NOT NULL,
  reply_to TEXT,
  status TEXT NOT NULL DEFAULT 'sending',
  created_at INTEGER NOT NULL,
  UNIQUE(player_id, bottle, day)
);
INSERT INTO three_v2_bottle_messages_paw SELECT * FROM three_v2_bottle_messages;
DROP TABLE three_v2_bottle_messages;
ALTER TABLE three_v2_bottle_messages_paw RENAME TO three_v2_bottle_messages;

CREATE INDEX bottle_scores_record ON bottle_scores(bottle_id,best_score DESC);

CREATE INDEX three_bottle_scores_record ON three_bottle_scores(bottle_id, best_score DESC);

CREATE INDEX three_v2_bottle_scores_record ON three_v2_bottle_scores(bottle_id, best_score DESC);

CREATE TRIGGER first_bottle_scores_record AFTER INSERT ON bottle_scores WHEN NEW.best_score > 0 AND NEW.bottle_id <> 'lab-flask'
BEGIN
  INSERT INTO bottle_records (bottle_id,player_id,score) VALUES (NEW.bottle_id,NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>bottle_records.score;
END;

CREATE TRIGGER higher_bottle_scores_record AFTER UPDATE OF best_score ON bottle_scores WHEN NEW.best_score > 0 AND NEW.bottle_id <> 'lab-flask'
BEGIN
  INSERT INTO bottle_records (bottle_id,player_id,score) VALUES (NEW.bottle_id,NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>bottle_records.score;
END;

CREATE TRIGGER first_current_flask_record AFTER INSERT ON flask_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>bottle_records.score;
END;

CREATE TRIGGER higher_current_flask_record AFTER UPDATE OF best_score ON flask_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>bottle_records.score;
END;

CREATE TRIGGER three_first_bottle_scores_record AFTER INSERT ON three_bottle_scores WHEN NEW.best_score > 0 AND NEW.bottle_id <> 'lab-flask'
BEGIN
  INSERT INTO three_bottle_records (bottle_id, player_id, score) VALUES (NEW.bottle_id, NEW.player_id, NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id = excluded.player_id, score = excluded.score
  WHERE excluded.score > three_bottle_records.score;
END;

CREATE TRIGGER three_higher_bottle_scores_record AFTER UPDATE OF best_score ON three_bottle_scores WHEN NEW.best_score > 0 AND NEW.bottle_id <> 'lab-flask'
BEGIN
  INSERT INTO three_bottle_records (bottle_id, player_id, score) VALUES (NEW.bottle_id, NEW.player_id, NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id = excluded.player_id, score = excluded.score
  WHERE excluded.score > three_bottle_records.score;
END;

CREATE TRIGGER three_first_current_flask_record AFTER INSERT ON three_flask_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO three_bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>three_bottle_records.score;
END;

CREATE TRIGGER three_higher_current_flask_record AFTER UPDATE OF best_score ON three_flask_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO three_bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>three_bottle_records.score;
END;

CREATE TRIGGER three_v2_first_bottle_scores_record AFTER INSERT ON three_v2_bottle_scores WHEN NEW.best_score > 0 AND NEW.bottle_id <> 'lab-flask'
BEGIN
  INSERT INTO three_v2_bottle_records (bottle_id, player_id, score) VALUES (NEW.bottle_id, NEW.player_id, NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id = excluded.player_id, score = excluded.score
  WHERE excluded.score > three_v2_bottle_records.score;
END;

CREATE TRIGGER three_v2_higher_bottle_scores_record AFTER UPDATE OF best_score ON three_v2_bottle_scores WHEN NEW.best_score > 0 AND NEW.bottle_id <> 'lab-flask'
BEGIN
  INSERT INTO three_v2_bottle_records (bottle_id, player_id, score) VALUES (NEW.bottle_id, NEW.player_id, NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id = excluded.player_id, score = excluded.score
  WHERE excluded.score > three_v2_bottle_records.score;
END;

CREATE TRIGGER three_v2_first_current_flask_record AFTER INSERT ON three_v2_flask_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO three_v2_bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>three_v2_bottle_records.score;
END;

CREATE TRIGGER three_v2_higher_current_flask_record AFTER UPDATE OF best_score ON three_v2_flask_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO three_v2_bottle_records (bottle_id,player_id,score) VALUES ('lab-flask',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score
  WHERE excluded.score>three_v2_bottle_records.score;
END;

CREATE VIEW current_water_conical_bottle_scores AS
  SELECT player_id,bottle_id,best_score,highest_tile,best_at FROM bottle_scores WHERE bottle_id<>'conical-flask-water'
  UNION ALL SELECT player_id,'conical-flask-water',best_score,highest_tile,best_at FROM water_conical_current_scores;

CREATE TRIGGER first_water_conical_record AFTER INSERT ON water_conical_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO bottle_records(bottle_id,player_id,score) VALUES('conical-flask-water',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score WHERE excluded.score>bottle_records.score;
END;

CREATE TRIGGER higher_water_conical_record AFTER UPDATE OF best_score ON water_conical_current_scores WHEN NEW.best_score>0
BEGIN
  INSERT INTO bottle_records(bottle_id,player_id,score) VALUES('conical-flask-water',NEW.player_id,NEW.best_score)
  ON CONFLICT(bottle_id) DO UPDATE SET player_id=excluded.player_id,score=excluded.score WHERE excluded.score>bottle_records.score;
END;
