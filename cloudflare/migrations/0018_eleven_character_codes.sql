-- Extend displayed recovery codes without invalidating remembered ten-character
-- codes. Preserve the original derivation input for early nullable credentials.
CREATE TABLE player_accounts_eleven (
  code TEXT COLLATE NOCASE PRIMARY KEY CHECK(length(code)=11),
  two_id TEXT NOT NULL UNIQUE REFERENCES players(id),
  three_id TEXT NOT NULL UNIQUE REFERENCES three_v2_players(id),
  created_at INTEGER NOT NULL,
  two_token TEXT,
  three_token TEXT,
  credential_code TEXT
);
INSERT INTO player_accounts_eleven(code,two_id,three_id,created_at,two_token,three_token,credential_code)
SELECT code||'X',two_id,three_id,created_at,two_token,three_token,code FROM player_accounts;
DROP TABLE player_accounts;
ALTER TABLE player_accounts_eleven RENAME TO player_accounts;
CREATE TABLE player_code_aliases (
  alias_code TEXT COLLATE NOCASE PRIMARY KEY,
  code TEXT COLLATE NOCASE NOT NULL REFERENCES player_accounts(code) ON UPDATE CASCADE ON DELETE CASCADE
);
INSERT INTO player_code_aliases(alias_code,code)
SELECT credential_code,code FROM player_accounts;
