import {validValue} from '../browser/dist/merge-rules.js';
import {safePlayerName} from '../browser/dist/name-policy.js';
const IDS=['conical-flask'];
const RETIRED_BOTTLE='conical-flask-water';
export async function labAchievementsAPI(request,env,{identity,body,fail}){
  const db=env.ACHIEVEMENTS;let playerId;
  if(request.method==='POST'){
    const {id,hash}=await identity(request),data=await body(request);
    const player=await db.prepare('SELECT id FROM players WHERE id=? AND token_hash=?').bind(id,hash).first();
    if(!player)fail('This player identity could not be verified.',403);
    if(await db.prepare("SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=?").bind(id).first())fail('This player code was merged. Log in with the older code.',409);
    const records=data.bottles;
    if(!records||typeof records!=='object'||Array.isArray(records)||Object.entries(records).some(([b,r])=>
      (b!==RETIRED_BOTTLE&&!IDS.includes(b))||!r||!Number.isSafeInteger(r.score)||r.score<0||r.score>1000000000||r.score%2!==0||!validValue(r.highestTile,'two')))fail('Invalid Lab achievement.',400);
    const now=Date.now();
    // Already-open clients can still sync their dry score with an old water entry.
    const statements=Object.entries(records).filter(([b])=>IDS.includes(b)).map(([b,r])=>db.prepare(`INSERT INTO lab_scores(player_id,bottle_id,best_score,highest_tile,best_at)
      SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='two' AND player_id=?)
      ON CONFLICT(player_id,bottle_id) DO UPDATE SET
      best_at=CASE WHEN excluded.best_score>lab_scores.best_score THEN excluded.best_at ELSE lab_scores.best_at END,
      best_score=MAX(lab_scores.best_score,excluded.best_score),highest_tile=MAX(lab_scores.highest_tile,excluded.highest_tile)`)
      .bind(id,b,r.score,r.highestTile,now,id));
    if(statements.length)await db.batch(statements);
    playerId=id;
  }else if(request.method!=='GET')fail('Method not allowed.',405);
  const result=await db.batch(IDS.flatMap(b=>[
    db.prepare(`SELECT p.name,s.player_id,s.best_score AS score,s.highest_tile AS highestTile
      FROM lab_scores s JOIN players p ON p.id=s.player_id WHERE s.bottle_id=? AND s.best_score>0
      ORDER BY s.best_score DESC,s.best_at,s.player_id LIMIT 5`).bind(b),
    db.prepare('SELECT best_score AS score,highest_tile AS highestTile FROM lab_scores WHERE bottle_id=? AND player_id=?').bind(b,playerId??'')
  ]));
  return {mode:'lab',bottles:Object.fromEntries(IDS.map((b,i)=>[b,{
    leaderboard:result[i*2].results.map(({name,score,highestTile,player_id},rank)=>({name:safePlayerName(name),score,highestTile,rank:rank+1,isYou:player_id===playerId})),
    ...(playerId?{personal:result[i*2+1].results[0]??{score:0,highestTile:2}}:{})
  }]))};
}
