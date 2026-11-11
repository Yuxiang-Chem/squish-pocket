import {THREE_RECORD_EPOCH} from '../browser/dist/record-epoch.js';
const modes=['two','three'];
const prefix=mode=>mode==='two'?'':`three_v${THREE_RECORD_EPOCH}_`;
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
export function generatePlayerCode(){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(11)),n=>alphabet[n&31]).join('');
}
// This private recovery table holds bearer credentials just like the code.
// Neither credentials nor codes are exposed in public achievement responses.
async function credentials(account){
  return Object.fromEntries(await Promise.all(modes.map(async mode=>{
    let token=account[`${mode}_token`];
    if(!token){
      // The first deployed schema stored only codes. Recover its deterministic
      // bearer, then verify it against the target player inside the batch.
      const hex=await hash(`squish-player:${mode}:${account.credential_code??account.code}`);
      token=`${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
    }
    return [mode,{id:account[`${mode}_id`],token}];
  })));
}
function mergeStatements(db,mode,source,target,waterReset,labRecordsEnabled){
  const p=prefix(mode),out=[],add=(sql,...args)=>out.push(db.prepare(sql).bind(...args));
  const players=p+'players',scores=p+'bottle_scores',flask=p+'flask_current_scores';
  add(`UPDATE ${players} SET
    best_at=CASE WHEN best_score<(SELECT best_score FROM ${players} WHERE id=?) THEN (SELECT best_at FROM ${players} WHERE id=?) ELSE best_at END,
    best_score=MAX(best_score,(SELECT best_score FROM ${players} WHERE id=?)),
    highest_tile=MAX(highest_tile,(SELECT highest_tile FROM ${players} WHERE id=?)) WHERE id=?`,source,source,source,source,target);
  // Use authoritative corrected flask scores, never the historical raw maximum.
  if(mode==='two')add(`INSERT INTO flask_record_corrections(player_id,revision,best_score,highest_tile,best_at,corrected_at)
    SELECT ?,COALESCE((SELECT MAX(revision) FROM flask_record_corrections WHERE player_id IN (?,?)),0)+1,
      COALESCE(MAX(best_score),0),COALESCE(MAX(highest_tile),2),
      COALESCE((SELECT best_at FROM effective_flask_current_scores WHERE player_id IN (?,?) ORDER BY best_score DESC,best_at LIMIT 1),?),?
    FROM effective_flask_current_scores WHERE player_id IN (?,?)
    ON CONFLICT(player_id) DO UPDATE SET revision=excluded.revision,best_score=excluded.best_score,highest_tile=excluded.highest_tile,best_at=excluded.best_at,corrected_at=excluded.corrected_at`,target,source,target,source,target,Date.now(),Date.now(),source,target);
  const mergeScores=(table,sourceTable=table,withBottle=false,extra='')=>{
    const columns=withBottle?'player_id,bottle_id,best_score,highest_tile,best_at':'player_id,best_score,highest_tile,best_at';
    add(`INSERT INTO ${table}(${columns}) SELECT ?,${withBottle?'bottle_id,':''}best_score,highest_tile,best_at FROM ${sourceTable} WHERE player_id=? ${extra}
      ON CONFLICT(${withBottle?'player_id,bottle_id':'player_id'}) DO UPDATE SET
      best_at=CASE WHEN excluded.best_score>${table}.best_score THEN excluded.best_at ELSE ${table}.best_at END,
      best_score=MAX(${table}.best_score,excluded.best_score),highest_tile=MAX(${table}.highest_tile,excluded.highest_tile)`,target,source);
  };
  mergeScores(scores,scores,true,waterReset&&mode==='two'?"AND bottle_id NOT IN ('lab-flask','conical-flask-water')":"AND bottle_id<>'lab-flask'");
  if(mode==='three')mergeScores(flask);
  else {
    mergeScores('water_conical_current_scores');
    if(labRecordsEnabled)mergeScores('lab_scores','lab_scores',true);
  }
  const effective=mode==='two'?'effective_flask_current_scores':flask;
  add(`INSERT INTO ${scores}(player_id,bottle_id,best_score,highest_tile,best_at)
    SELECT player_id,'lab-flask',best_score,highest_tile,best_at FROM ${effective} WHERE player_id=?
    ON CONFLICT(player_id,bottle_id) DO UPDATE SET best_score=excluded.best_score,highest_tile=MAX(${scores}.highest_tile,excluded.highest_tile),best_at=excluded.best_at`,target);
  add(`UPDATE ${scores} SET highest_tile=MAX(highest_tile,COALESCE((SELECT highest_tile FROM ${scores} WHERE player_id=? AND bottle_id='lab-flask'),?)) WHERE player_id=? AND bottle_id='lab-flask'`,source,mode==='two'?2:1,target);
  // Retain the existing champion on ties, including when the source held it.
  add(`UPDATE ${p}world_record SET player_id=? WHERE player_id=?`,target,source);
  add(`UPDATE ${p}bottle_records SET player_id=? WHERE player_id=?`,target,source);
  add(`INSERT INTO milestone_runs(merge_mode,achievement_epoch,player_id,run_id,merge_count)
    SELECT merge_mode,achievement_epoch,?,run_id,merge_count FROM milestone_runs WHERE player_id=? AND merge_mode=?
    ON CONFLICT(merge_mode,achievement_epoch,player_id,run_id) DO UPDATE SET merge_count=MAX(milestone_runs.merge_count,excluded.merge_count)`,target,source,mode);
  add('DELETE FROM milestone_runs WHERE player_id=? AND merge_mode=?',source,mode);
  for(const table of ['record_messages','bottle_messages']){
    const name=p+table,match=table==='bottle_messages'?' AND target.bottle=source.bottle':'';
    add(`UPDATE ${name} AS source SET player_id=? WHERE player_id=? AND NOT EXISTS(SELECT 1 FROM ${name} target WHERE target.player_id=? AND target.day=source.day${match})`,target,source,target);
  }
  // Keep historical messages and their FK rows, but remove retired scores from
  // every live leaderboard and unique-achiever count.
  if(mode==='two'&&labRecordsEnabled)add('DELETE FROM lab_scores WHERE player_id=?',source);
  for(const table of [scores,flask,...(mode==='two'?['water_conical_current_scores','flask_record_corrections']:[])])add(`DELETE FROM ${table} WHERE player_id=?`,source);
  add(`INSERT INTO retired_players(merge_mode,player_id,token_hash,target_id) SELECT ?,id,token_hash,? FROM ${players} WHERE id=?`,mode,target,source);
  add(`UPDATE ${players} SET best_score=0,highest_tile=? WHERE id=?`,mode==='two'?2:1,source);
  return out;
}
export async function playerCodes(request,env,readBody,waterReset){
  const labRecordsEnabled=!!(await env.ACHIEVEMENTS.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='lab_scores'").first());
  const db=env.ACHIEVEMENTS,data=await readBody(request);
  if(!data.profiles||modes.some(mode=>!uuid(data.profiles[mode]?.id)||!uuid(data.profiles[mode]?.token)))fail('Your player identity is missing. Reload and try again.',401);
  const source=data.profiles,hashes=Object.fromEntries(await Promise.all(modes.map(async mode=>[mode,await hash(source[mode].token)])));
  for(const mode of modes){
    const found=await db.prepare(`SELECT token_hash FROM ${prefix(mode)}players WHERE id=?`).bind(source[mode].id).first();
    if(!found||found.token_hash!==hashes[mode])fail('This player identity could not be verified.',403);
  }
  let account,newAccount=false,creating=data.code===undefined;
  if(!creating){
    // Count all code attempts, including nonexistent codes, in a bounded window.
    const client=await hash(request.headers.get('CF-Connecting-IP')??'local'),window=Math.floor(Date.now()/900000);
    const limit=await db.prepare(`INSERT INTO player_login_limits(client,window,attempts) VALUES(?,?,1)
      ON CONFLICT(client) DO UPDATE SET window=excluded.window,attempts=CASE WHEN player_login_limits.window=excluded.window THEN player_login_limits.attempts+1 ELSE 1 END RETURNING attempts`).bind(client,window).first();
    if(limit.attempts>20)fail('Too many login attempts. Please try again in 15 minutes.',429);
    await db.prepare('DELETE FROM player_login_limits WHERE window<?').bind(window-1).run();
    const code=typeof data.code==='string'?data.code.trim().toUpperCase():'';
    if(!/^[A-Z0-9]{10,11}$/.test(code))fail('Enter an 11-character player code.');
    account=await db.prepare('SELECT * FROM player_accounts WHERE code=?').bind(code).first();
    account??=await db.prepare('SELECT a.* FROM player_accounts a JOIN player_code_aliases l ON l.code=a.code WHERE l.alias_code=?').bind(code).first();
    if(!account)fail('Player code not found. Check your code and try again.',404);
  }else{
    account=await db.prepare('SELECT * FROM player_accounts WHERE two_id=? OR three_id=?').bind(source.two.id,source.three.id).first();
    if(account&&(account.two_id!==source.two.id||account.three_id!==source.three.id))fail('Your player changed in another tab. Reload to continue.',409);
    if(account){account.two_token??=source.two.token;account.three_token??=source.three.token;}
    if(!account){newAccount=true;account={code:generatePlayerCode(),two_id:source.two.id,three_id:source.three.id,two_token:source.two.token,three_token:source.three.token,created_at:Date.now()};}
  }
  const target=await credentials(account),statements=[],guard=crypto.randomUUID();
  // Guard all relevant identities and the target code inside the transaction.
  const conditions=[],params=[];
  for(const mode of modes){
    conditions.push(`EXISTS(SELECT 1 FROM ${prefix(mode)}players WHERE id=? AND token_hash=?)`);params.push(source[mode].id,hashes[mode]);
    if(!creating){conditions.push(`EXISTS(SELECT 1 FROM ${prefix(mode)}players WHERE id=? AND token_hash=?)`);params.push(target[mode].id,await hash(target[mode].token));}
    if(creating){conditions.push('NOT EXISTS(SELECT 1 FROM retired_players WHERE merge_mode=? AND player_id=?)');params.push(mode,source[mode].id);}
    if(source[mode].id!==target[mode].id){
      const retired=await db.prepare('SELECT target_id FROM retired_players WHERE merge_mode=? AND player_id=?').bind(mode,source[mode].id).first();
      if(retired&&retired.target_id!==target[mode].id)fail('Your player changed in another tab. Reload to continue.',409);
      // A lost response may retry a completed merge; never merge it twice.
      if(!retired)conditions.push(`NOT EXISTS(SELECT 1 FROM retired_players WHERE merge_mode='${mode}' AND player_id=?)`),params.push(source[mode].id);
    }
  }
  if(newAccount){conditions.push('NOT EXISTS(SELECT 1 FROM player_code_aliases WHERE alias_code=?)');params.push(account.code);}
  if(!creating){conditions.push('EXISTS(SELECT 1 FROM player_accounts WHERE code=?)');params.push(account.code);}
  statements.push(db.prepare(`INSERT INTO player_merge_guards(id,valid) SELECT ?,CASE WHEN ${conditions.join(' AND ')} THEN 1 ELSE 0 END`).bind(guard,...params));
  if(creating){
    for(const mode of modes){
      const retired=await db.prepare('SELECT 1 FROM retired_players WHERE merge_mode=? AND player_id=?').bind(mode,source[mode].id).first();
      if(retired)fail('This player code was merged. Log in with the older code.',409);
    }
    if(newAccount)statements.push(db.prepare('INSERT INTO player_accounts(code,two_id,three_id,two_token,three_token,created_at) VALUES(?,?,?,?,?,?)').bind(account.code,account.two_id,account.three_id,account.two_token,account.three_token,account.created_at));
  }else{
    for(const mode of modes)if(source[mode].id!==target[mode].id){
      const retired=await db.prepare('SELECT 1 FROM retired_players WHERE merge_mode=? AND player_id=?').bind(mode,source[mode].id).first();
      if(!retired)statements.push(...mergeStatements(db,mode,source[mode].id,target[mode].id,waterReset,labRecordsEnabled));
    }
    statements.push(db.prepare('DELETE FROM player_accounts WHERE code<>? AND (two_id=? OR three_id=?)').bind(account.code,source.two.id,source.three.id));
  }
  statements.push(db.prepare('UPDATE player_accounts SET two_token=?,three_token=? WHERE code=?').bind(target.two.token,target.three.token,account.code));
  statements.push(db.prepare('DELETE FROM player_merge_guards WHERE id=?').bind(guard));
  try{await db.batch(statements);}catch(error){
    if(String(error.message).includes('CHECK constraint')||String(error.message).includes('UNIQUE constraint'))fail('Your player changed in another tab. Reload and try again.',409);
    throw error;
  }
  for(const mode of modes){const player=await db.prepare(`SELECT name FROM ${prefix(mode)}players WHERE id=?`).bind(target[mode].id).first();target[mode].name=player.name;}
  return Response.json({code:account.code,profiles:target},{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
