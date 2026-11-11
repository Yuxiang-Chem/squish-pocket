// Build a guarded, private maintenance operation; do not log its returned SQL.
export function renamePlayerCodeSQL(previous,next){
  if(typeof previous!=='string'||!/^[a-z0-9]{10,11}$/i.test(previous)||typeof next!=='string'||!/^[a-z0-9]{11}$/i.test(next))throw new Error('Expected an existing code and an eleven-character replacement.');
  const old=previous.toUpperCase(),canonical=old.length===10?old+'X':old,id=crypto.randomUUID();
  const linked=`EXISTS(SELECT 1 FROM player_code_aliases l JOIN player_accounts a ON a.code=l.code WHERE l.alias_code='${old}' AND a.code='${next}')`;
  return `INSERT INTO player_merge_guards(id,valid) SELECT '${id}',CASE WHEN
    (EXISTS(SELECT 1 FROM player_accounts WHERE code='${canonical}')
      AND NOT EXISTS(SELECT 1 FROM player_accounts WHERE code='${next}' AND code<>'${canonical}')
      AND NOT EXISTS(SELECT 1 FROM player_code_aliases WHERE alias_code='${next}' AND code<>'${canonical}'))
    OR ${linked} THEN 1 ELSE 0 END;
INSERT INTO player_code_aliases(alias_code,code) SELECT code,code FROM player_accounts WHERE code='${canonical}' ON CONFLICT(alias_code) DO NOTHING;
UPDATE player_accounts SET code='${next}' WHERE code='${canonical}';
INSERT INTO player_merge_guards(id,valid) SELECT '${id}-verified',CASE WHEN ${linked} THEN 1 ELSE 0 END;
DELETE FROM player_merge_guards WHERE id IN ('${id}','${id}-verified');\n`;
}
