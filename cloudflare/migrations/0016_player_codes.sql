-- One recovery code connects the existing, independently scored game modes.
-- Codes are private credentials; never include them in public boards or logs.
CREATE TABLE player_accounts (
  code TEXT PRIMARY KEY CHECK(length(code)=10),
  two_id TEXT NOT NULL UNIQUE REFERENCES players(id),
  three_id TEXT NOT NULL UNIQUE REFERENCES three_v2_players(id),
  created_at INTEGER NOT NULL
);
CREATE TABLE retired_players (
  merge_mode TEXT NOT NULL,
  player_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  target_id TEXT NOT NULL,
  PRIMARY KEY(merge_mode,player_id)
);
CREATE TABLE player_login_limits (
  client TEXT PRIMARY KEY,
  window INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
-- Fail the entire D1 batch if credentials changed between validation and merge.
CREATE TABLE player_merge_guards (
  id TEXT PRIMARY KEY,
  valid INTEGER NOT NULL CHECK(valid=1)
);
