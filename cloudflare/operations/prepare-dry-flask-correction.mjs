import {pathToFileURL} from 'node:url';

// Generates a guarded, reviewable SQL file; never connects to either database.
export function correctionSQL(playerId,expectedScore,score){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(playerId)||
      ![expectedScore,score].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9&&n%4===0)||score>=expectedScore)throw new Error('Expected a player UUID and a lower valid Two Combine score.');
  return `-- Back up the database and deploy migration 0015 + the matching client/API first.
-- A changed holder, changed score, or existing correction makes this a no-op.
INSERT INTO flask_record_corrections (player_id,revision,best_score,highest_tile,best_at,corrected_at)
SELECT f.player_id,1,${score},f.highest_tile,f.best_at,CAST(strftime('%s','now') AS INTEGER)*1000
FROM flask_current_scores f JOIN bottle_records r ON r.bottle_id='lab-flask' AND r.player_id=f.player_id
WHERE f.player_id='${playerId}' AND f.best_score=${expectedScore} AND r.score=${expectedScore}
  AND NOT EXISTS (SELECT 1 FROM flask_record_corrections WHERE player_id=f.player_id);

-- Re-elect the highest eligible score, retaining the incumbent on ties.
UPDATE bottle_records AS r SET (player_id,score)=(
  SELECT f.player_id,f.best_score FROM effective_flask_current_scores f WHERE f.best_score>0
  ORDER BY f.best_score DESC,CASE WHEN f.player_id='${playerId}' THEN 0 ELSE 1 END,f.best_at,f.player_id LIMIT 1)
WHERE r.bottle_id='lab-flask' AND r.player_id='${playerId}' AND r.score=${expectedScore}
  AND EXISTS (SELECT 1 FROM flask_record_corrections WHERE player_id=r.player_id AND revision=1 AND best_score=${score});
`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [playerId,expected,corrected]=process.argv.slice(2);
  process.stdout.write(correctionSQL(playerId,Number(expected),Number(corrected)));
}
