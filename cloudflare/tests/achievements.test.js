import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../api.js';
import {correctionSQL} from '../operations/prepare-dry-flask-correction.mjs';

// Execute the actual parameterized statements against SQLite, D1's SQL engine.
function setup({beforeReset=false,beforeThree=false,beforeFresh=false,beforeTotals=false,beforePaw=false,beforeCodeUpgrade=false} = {}) {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0001_achievements.sql', import.meta.url), 'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0002_bottle_records.sql', import.meta.url), 'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0003_import_existing_bottle_scores.sql', import.meta.url), 'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0004_bottle_record_messages.sql', import.meta.url), 'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0005_water_bottle_records.sql', import.meta.url), 'utf8'));
  if(!beforeReset)sql.exec(readFileSync(new URL('../migrations/0006_reset_dry_flask_world_record.sql', import.meta.url), 'utf8'));
  if(!beforeReset)sql.exec(readFileSync(new URL('../migrations/0007_reset_dry_flask_personal_scores.sql', import.meta.url), 'utf8'));
  if(!beforeReset)sql.exec(readFileSync(new URL('../migrations/0008_laboratory_vessels.sql', import.meta.url), 'utf8'));
  if(!beforeReset)sql.exec(readFileSync(new URL('../migrations/0009_laboratory_water_vessels.sql', import.meta.url), 'utf8'));
  if(!beforeThree)sql.exec(readFileSync(new URL('../migrations/0010_three_combine.sql', import.meta.url), 'utf8'));
  if(!beforeThree&&!beforeFresh)sql.exec(readFileSync(new URL('../migrations/0011_three_combine_fresh_achievements.sql',import.meta.url),'utf8'));
  if(!beforeTotals)sql.exec(readFileSync(new URL('../migrations/0012_milestone_totals.sql',import.meta.url),'utf8'));
  if(!beforeReset)sql.exec(readFileSync(new URL('../migrations/0013_water_conical_record_season.sql',import.meta.url),'utf8'));
  if(!beforePaw&&!beforeReset&&!beforeThree&&!beforeFresh)sql.exec(readFileSync(new URL('../migrations/0014_cat_paw_cup.sql',import.meta.url),'utf8'));
  const correctionSchema=readFileSync(new URL('../migrations/0015_dry_flask_record_corrections.sql',import.meta.url),'utf8');
  // Historical table-rebuild fixtures use today's handler, but must not install
  // new cross-table triggers before the historical rebuild they are testing.
  sql.exec(beforeReset||beforeThree||beforeFresh||beforePaw?correctionSchema.split('CREATE TRIGGER')[0]:correctionSchema);
  const codeSchema=readFileSync(new URL('../migrations/0016_player_codes.sql',import.meta.url),'utf8')+(beforeCodeUpgrade?'':readFileSync(new URL('../migrations/0017_player_code_credentials.sql',import.meta.url),'utf8'));
  sql.exec(beforeReset||beforeThree||beforeFresh||beforeTotals||beforePaw?codeSchema.split('CREATE TRIGGER')[0]:codeSchema);
  if(!beforeCodeUpgrade&&!beforeReset&&!beforeThree&&!beforeFresh)sql.exec(readFileSync(new URL('../migrations/0018_eleven_character_codes.sql',import.meta.url),'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0019_lab_conical_achievements.sql',import.meta.url),'utf8'));
  const db = {prepare(query) {
    return {values: [], bind(...values) { this.values = values; return this; },
      async run() { const result = sql.prepare(query).run(...this.values); return {meta: {changes: result.changes}}; },
      async all() { return {results: sql.prepare(query).all(...this.values)}; },
      async first() { return sql.prepare(query).get(...this.values) ?? null; }
    };
  }, async batch(statements) { sql.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.all());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;} }};
  const emails = [];
  const env = {ACHIEVEMENTS: db, EMAIL_ENABLED: 'true', EMAIL_FROM: 'records@chemisgreat.online',
    EMAIL: {async send(message) { emails.push(message); return {messageId: crypto.randomUUID()}; }}};
  const player = () => ({id: crypto.randomUUID(), token: crypto.randomUUID()});
  async function request(path, data, identity, extraHeaders = {},hostname='game.example') {
    if(data&&path.includes('merge=three')&&data.achievementEpoch===undefined)data={...data,achievementEpoch:2};
    const response = await worker.fetch(new Request(`https://${hostname}${path}`, {
      method: data ? 'POST' : 'GET', headers: {'Content-Type': 'application/json',
        ...(identity ? {'X-Player-Id': identity.id, Authorization: `Bearer ${identity.token}`} : {}), ...extraHeaders},
      ...(data ? {body: JSON.stringify(data)} : {})
    }), env);
    return {status: response.status, data: await response.json()};
  }
  const submit = (identity, score = 2048, highestTile = 2048, name = 'Squishy') => request('/api/achievements', {score, highestTile, name}, identity);
  return {env, emails, sql, player, request, submit};
}

test('corrected dry records resist stale replay and legacy writes while new rounds can beat them',async()=>{
 const t=setup(),a=t.player(),b=t.player();
 const payload=(score=20840,revision)=>({name:'Dimman',score,highestTile:2048,
   bottles:{'lab-flask':{score,highestTile:2048},'lab-flask-water':{score:400,highestTile:64}},
   flaskRecord:{epoch:2,score,highestTile:2048,...(revision===undefined?{}:{revision})}});
 assert.equal((await t.request('/api/achievements',payload(),a)).status,200);
 t.sql.exec(correctionSQL(a.id,20840,19420));
 for(const score of [20840,24000]){
   const r=await t.request('/api/achievements',payload(score),a);
   assert.equal(r.status,200);assert.equal(r.data.bottles['lab-flask'].record.score,19420);
   assert.equal(r.data.bottles['lab-flask'].recordPersonal.score,19420);
   assert.equal(r.data.bottles['lab-flask'].personal.score,19420);
   assert.equal(r.data.bottles['lab-flask'].correctionRevision,1);
   assert.equal(r.data.bottles['lab-flask-water'].personal.score,400);
   assert.equal(r.data.personal.score,score,'Overall history is preserved');
 }
 // Simulate the SQL from an old deployed Worker, bypassing the new API check.
 t.sql.prepare('UPDATE flask_current_scores SET best_score=26000 WHERE player_id=?').run(a.id);
 t.sql.prepare("UPDATE bottle_records SET score=28000 WHERE bottle_id='lab-flask' AND player_id=?").run(a.id);
 let board=(await t.request('/api/achievements')).data.bottles['lab-flask'];
 assert.equal(board.record.score,19420);assert.equal(board.leaderboard[0].score,19420);
 assert.equal(board.correctionRevision,undefined,'Public responses contain no player correction metadata');
 const forged=await t.request('/api/achievements',payload(28000,1),{id:a.id,token:crypto.randomUUID()});
 assert.equal(forged.status,403);
 for(const revision of [0,2])assert.equal((await t.request('/api/achievements',payload(28000,revision),a)).data.bottles['lab-flask'].record.score,19420);
 for(const score of [19424,20840,28000]){
   const r=await t.request('/api/achievements',payload(score,1),a);
   assert.equal(r.status,200);assert.equal(r.data.bottles['lab-flask'].record.score,score,'No permanent score ceiling');
 }
 t.sql.exec(correctionSQL(a.id,20840,19420));
 assert.equal((await t.request('/api/achievements')).data.bottles['lab-flask'].record.score,28000,'Re-running correction cannot erase a new record');
 assert.equal((await t.request('/api/achievements',payload(28004),b)).data.bottles['lab-flask'].record.score,28004,'Other players need no revision');
 const triple={name:'Triple',score:2187,highestTile:2187,bottles:{'lab-flask':{score:2187,highestTile:2187}},flaskRecord:{epoch:2,score:2187,highestTile:2187}};
 assert.equal((await t.request('/api/achievements?merge=three',triple,a)).data.bottles['lab-flask'].record.score,2187);
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('correction elects another player when their eligible score is higher and refuses a changed target',async()=>{
 const t=setup(),a=t.player(),b=t.player();
 const payload=score=>({name:'Player',score,highestTile:2048,bottles:{'lab-flask':{score,highestTile:2048}},flaskRecord:{epoch:2,score,highestTile:2048}});
 await t.request('/api/achievements',payload(20840),a);await t.request('/api/achievements',payload(20000),b);
 t.sql.exec(correctionSQL(a.id,20844,19420));
 assert.equal(t.sql.prepare('SELECT COUNT(*) AS n FROM flask_record_corrections').get().n,0);
 t.sql.exec(correctionSQL(a.id,20840,19420));
 assert.equal(t.sql.prepare("SELECT player_id FROM bottle_records WHERE bottle_id='lab-flask'").get().player_id,b.id);
 assert.equal((await t.request('/api/achievements')).data.bottles['lab-flask'].record.score,20000);
});

test('reserved names normalize to default for old clients without dropping scores or changing identity',async()=>{
 const t=setup(),a=t.player();
 await t.request('/api/achievements',{name:'Alice',score:4096,highestTile:2048,bottles:{classic:{score:4096,highestTile:2048}}},a);
 for(const name of ['yuxiang','余项','鱼香','宇翔','Yú Xiàng','ＹＵＸＩＡＮＧ','Yu香']){
  const r=await t.request('/api/achievements',{name,score:4,highestTile:2},a);
  assert.equal(r.status,200);assert.equal(r.data.playerName,'A squishy friend');assert.equal(r.data.personal.score,4096);
  assert.equal(r.data.bottles.classic.personal.score,4096);
  assert.equal(t.sql.prepare('SELECT name FROM players WHERE id=?').get(a.id).name,'A squishy friend');
 }
 const forged=await t.request('/api/achievements',{name:'宇翔',score:8192,highestTile:4096},{id:a.id,token:crypto.randomUUID()});
 assert.equal(forged.status,403);
 for(const mode of ['two','three']){
  const b=t.player();const r=await t.request('/api/achievements?merge='+mode,{name:'魚香',score:mode==='three'?2187:4096,highestTile:mode==='three'?2187:2048},b);
  assert.equal(r.status,200);assert.equal(r.data.playerName,'A squishy friend');
 }
});

test('legacy names are masked on overall/bottle leaderboards before a stored rename completes',async()=>{
 const t=setup(),a=t.player();await t.request('/api/achievements',{name:'Alice',score:4096,highestTile:2048,bottles:{classic:{score:4096,highestTile:2048}}},a);
 t.sql.prepare('UPDATE players SET name=? WHERE id=?').run('余项',a.id);
 const r=await t.request('/api/achievements');assert.equal(r.data.record.name,'A squishy friend');
 assert.equal(r.data.leaderboard[0].name,'A squishy friend');assert.equal(r.data.bottles.classic.record.name,'A squishy friend');assert.equal(r.data.bottles.classic.leaderboard[0].name,'A squishy friend');
 assert.equal(r.data.record.score,4096);
});

test('counts unique achievers, keeps milestones and best across restarts and out-of-order updates', async () => {
  const t = setup(), a = t.player(), b = t.player();
  const empty = await t.request('/api/achievements');
  assert.equal(empty.data.reached2048, 0); assert.equal(empty.data.record, null);
  await t.submit(a); await t.submit(a);
  const reset = await t.submit(a, 0, 2);
  assert.equal(reset.data.personal.score, 2048); assert.equal(reset.data.personal.highestTile, 2048);
  let result = await t.request('/api/achievements');
  assert.equal(result.data.reached2048, 1); assert.equal(result.data.record.score, 2048);
  await t.submit(b, 3000, 1024);
  result = await t.submit(b, 4096, 4096);
  assert.equal(result.data.reached2048, 2); assert.equal(result.data.highestTile, 4096);
  assert.equal(result.data.record.score, 4096); assert.equal(result.data.isRecordHolder, true);
  const publicSummary = await t.request('/api/achievements');
  assert.equal(JSON.stringify(publicSummary.data).includes(a.token), false);
  assert.equal(JSON.stringify(publicSummary.data).includes(a.id), false);
});

test('tie keeps first holder; a new high score transfers message permission', async () => {
  const t = setup(), a = t.player(), b = t.player();
  await t.submit(a, 2000, 1024, 'First');
  assert.equal((await t.submit(b, 2000, 2048, 'Second')).data.isRecordHolder, false);
  assert.equal((await t.submit(a, 2000, 1024)).data.isRecordHolder, true);
  await t.submit(b, 2004, 2048);
  assert.equal((await t.request('/api/record-message', {message: 'Hello'}, a)).status, 403);
  assert.equal((await t.request('/api/record-message', {message: 'I did it!'}, b)).status, 200);
});

test('existing identity cannot be overwritten or used to send by another token', async () => {
  const t = setup(), a = t.player(), forged = {...a, token: crypto.randomUUID()};
  await t.submit(a);
  assert.equal((await t.submit(forged, 4096)).status, 403);
  assert.equal((await t.request('/api/record-message', {message: 'Fake'}, forged)).status, 403);
  assert.equal((await t.request('/api/achievements')).data.record.score, 2048);
});

test('message sends from server to fixed inbox, supports reply address and escapes HTML', async () => {
  const t = setup(), a = t.player(); await t.submit(a, 2048, 2048, '<b>Friend</b>');
  const result = await t.request('/api/record-message', {message: '<script>Hello</script>', replyTo: 'friend@example.com', to: 'attacker@example.com'}, a);
  assert.equal(result.status, 200); assert.equal(result.data.sent, true);
  assert.equal(t.emails.length, 1); assert.equal(t.emails[0].to, 'chem.xjtlu@gmail.com');
  assert.equal(t.emails[0].replyTo, 'friend@example.com');
  assert.match(t.emails[0].text, /Highest score: 2048/);
  assert.match(t.emails[0].html, /&lt;script&gt;Hello&lt;\/script&gt;/);
  assert.equal((await t.request('/api/record-message', {message: 'Again'}, a)).status, 429);
  assert.equal(t.emails.length, 1);
});

test('provider failure releases daily claim and unavailable email never claims success', async () => {
  const t = setup(), a = t.player(); await t.submit(a);
  t.env.EMAIL_ENABLED = 'false';
  assert.equal((await t.request('/api/record-message', {message: 'Hi'}, a)).status, 503);
  t.env.EMAIL_ENABLED = 'true'; const send = t.env.EMAIL.send;
  t.env.EMAIL.send = async () => { throw new Error('Provider failed'); };
  assert.equal((await t.request('/api/record-message', {message: 'Hi'}, a)).status, 502);
  t.env.EMAIL.send = send;
  assert.equal((await t.request('/api/record-message', {message: 'Retry'}, a)).status, 200);
});

test('rejects invalid records, oversized messages and cross-origin requests', async () => {
  const t = setup(), a = t.player();
  assert.equal((await t.submit(a, -4)).status, 400);
  assert.equal((await t.submit(a, 2049)).status, 400);
  assert.equal((await t.submit(a, 2048, 2049)).status, 400);
  assert.equal((await t.submit(a, 2048, 2048, 'a'.repeat(33))).status, 400);
  await t.submit(a);
  assert.equal((await t.request('/api/record-message', {message: 'a'.repeat(2001)}, a)).status, 400);
  assert.equal((await t.request('/api/record-message', {message: 'Hello', replyTo: 'x\r\nBcc: x@test.com'}, a)).status, 400);
  assert.equal((await t.request('/api/record-message', {message: 'a'.repeat(9000)}, a)).status, 413);
  assert.equal((await t.request('/api/achievements', null, null, {Origin: 'https://evil.example'})).status, 403);
});

test('bottle records have independent winners, deterministic ties, and monotonic personal bests', async () => {
  const t = setup(), a = t.player(), b = t.player();
  const submit = (player, name, bottles) => t.request('/api/achievements', {name, score: Math.max(...Object.values(bottles).map(r => r.score)), highestTile: 2048, bottles, ...(bottles['lab-flask'] ? {flaskRecord:{epoch:2,...bottles['lab-flask']}} : {})}, player);
  const empty = (await t.request('/api/achievements')).data;
  assert.equal(empty.bottles.classic.record, null);assert.equal(empty.bottles['lab-flask'].record, null);
  await submit(a, 'First', {classic: {score: 2048, highestTile: 1024}, 'lab-flask': {score: 128, highestTile: 32}});
  let response = await submit(b, 'Second', {classic: {score: 2048, highestTile: 2048}, 'lab-flask': {score: 512, highestTile: 256}});
  assert.equal(response.data.bottles.classic.record.name, 'First');assert.equal(response.data.bottles['lab-flask'].record.name, 'Second');
  assert.equal(response.data.bottles.classic.highestTile, 2048);
  assert.equal(response.data.isRecordHolder, false);
  response = await submit(a, 'Renamed', {classic: {score: 0, highestTile: 2}, 'lab-flask': {score: 0, highestTile: 2}});
  assert.equal(response.data.bottles.classic.record.name, 'Renamed');assert.equal(response.data.bottles.classic.personal.score, 2048);
  assert.equal(response.data.bottles['lab-flask'].personal.score, 128);
  response = await submit(b, 'Second', {classic: {score: 2052, highestTile: 2048}});
  assert.equal(response.data.bottles.classic.record.name, 'Second');
  const publicSummary = (await t.request('/api/achievements')).data;
  assert.equal(JSON.stringify(publicSummary).includes(a.id), false);assert.equal(JSON.stringify(publicSummary).includes(a.token), false);
});

test('legacy scores remain on overall board and forged or invalid bottle submissions cannot change records', async () => {
  const t = setup(), a = t.player();await t.submit(a, 4096);
  assert.equal((await t.request('/api/achievements')).data.bottles.classic.record, null);
  const valid = {name: 'Friend', score: 4096, highestTile: 2048, bottles: {classic: {score: 512, highestTile: 128}}};
  assert.equal((await t.request('/api/achievements', valid, {...a, token: crypto.randomUUID()})).status, 403);
  for (const bottles of [null, [], {fake: {score: 4, highestTile: 2}}, {classic: {score: 4097, highestTile: 2}}, {classic: {score: 4100, highestTile: 2}}, {'lab-flask': {score: 128, highestTile: 4096}}]) {
    assert.equal((await t.request('/api/achievements', {...valid, bottles}, a)).status, 400);
  }
  assert.equal((await t.request('/api/achievements', valid, a)).status, 200);
  const result = (await t.request('/api/achievements')).data;
  assert.equal(result.record.score, 4096);assert.equal(result.bottles.classic.record.score, 512);assert.equal(result.bottles['lab-flask'].record, null);
});

test('migration imports the earlier live bottle layout without losing scores or tied holders', () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0001_achievements.sql', import.meta.url), 'utf8'));
  sql.exec(`CREATE TABLE player_scores (id TEXT, bottle TEXT, token_hash TEXT, name TEXT, best_score INTEGER, highest_tile INTEGER, best_at INTEGER, created_at INTEGER, PRIMARY KEY(id,bottle));
    CREATE TABLE bottle_record (bottle TEXT PRIMARY KEY, player_id TEXT, score INTEGER);
    CREATE TRIGGER first_bottle_record AFTER INSERT ON player_scores BEGIN SELECT 1; END;
    CREATE TRIGGER higher_bottle_record AFTER UPDATE ON player_scores BEGIN SELECT 1; END;
    INSERT INTO players VALUES ('overall','hash','Overall',16364,2048,1,1);
    INSERT INTO player_scores VALUES ('a','lab-flask','hash-a','First holder',9036,2048,2,1),('b','lab-flask','hash-b','Tied player',9036,2048,1,1),('overall','classic','hash','Overall',16364,2048,1,1);
    INSERT INTO bottle_record VALUES ('lab-flask','a',9036),('classic','overall',16364);`);
  sql.exec(readFileSync(new URL('../migrations/0002_bottle_records.sql', import.meta.url), 'utf8'));
  const bridge = readFileSync(new URL('../migrations/0003_import_existing_bottle_scores.sql', import.meta.url), 'utf8');
  sql.exec(bridge);
  assert.equal(sql.prepare("SELECT score FROM bottle_records WHERE bottle_id='classic'").get().score,16364);
  assert.equal(sql.prepare("SELECT score FROM bottle_records WHERE bottle_id='lab-flask'").get().score,9036);
  assert.equal(sql.prepare("SELECT player_id FROM bottle_records WHERE bottle_id='lab-flask'").get().player_id,'a');
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM bottle_scores').get().n,3);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM player_scores').get().n,3);
  sql.exec(bridge);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM bottle_scores').get().n,3);
  sql.close();
});

test('already-open legacy clients can still submit attributed bottle records', async () => {
  const t = setup(), a = t.player();
  const response = await t.request('/api/achievements', {name:'Legacy',score:512,highestTile:128,bottle:'lab-flask'},a);
  assert.equal(response.status,200);assert.equal(response.data.bottles['lab-flask'].personal.score,0);
  assert.equal(response.data.bottles.classic.record,null);
  assert.equal(response.data.bottles['lab-flask'].record,null,'Legacy submissions cannot restore a reset world record');
});

test('dry flask reset preserves historical personal scores and every other world board; stale uploads cannot undo it',async()=>{
  const t=setup({beforeReset:true}),a=t.player(),b=t.player();
  const old={name:'Previous holder',score:20000,highestTile:2048,bottles:{
    classic:{score:20000,highestTile:2048},'lab-flask':{score:13960,highestTile:2048},
    'classic-water':{score:4096,highestTile:512},'lab-flask-water':{score:2336,highestTile:256}
  }};
  // Seed the pre-reset schema directly; the new API expects the new table.
  t.sql.prepare('INSERT INTO players VALUES (?, ?, ?, ?, ?, ?, ?)').run(a.id,'hash','Previous holder',20000,2048,1,1);
  for(const [id,r] of Object.entries(old.bottles))t.sql.prepare('INSERT INTO bottle_scores VALUES (?, ?, ?, ?, ?)').run(a.id,id,r.score,r.highestTile,1);
  const before=t.sql.prepare('SELECT * FROM bottle_records WHERE bottle_id <> ? ORDER BY bottle_id').all('lab-flask');
  t.sql.exec(readFileSync(new URL('../migrations/0006_reset_dry_flask_world_record.sql',import.meta.url),'utf8'));
  assert.deepEqual(t.sql.prepare('SELECT * FROM bottle_records WHERE bottle_id <> ? ORDER BY bottle_id').all('lab-flask'),before);
  assert.equal(t.sql.prepare("SELECT COUNT(*) AS n FROM bottle_records WHERE bottle_id='lab-flask'").get().n,0);
  assert.equal(t.sql.prepare("SELECT best_score FROM bottle_scores WHERE bottle_id='lab-flask'").get().best_score,13960);
  t.sql.exec(readFileSync(new URL('../migrations/0007_reset_dry_flask_personal_scores.sql',import.meta.url),'utf8'));
  // Cached clients retain overall history but cannot reinstate reset dry scores.
  let result=await t.request('/api/achievements',old,b);
  assert.equal(result.status,200);assert.equal(result.data.bottles['lab-flask'].record,null);
  assert.equal(result.data.bottles['lab-flask'].personal.score,0);
  assert.equal(result.data.bottles['lab-flask'].highestTile,2);
  result=await t.request('/api/achievements',{...old,flaskRecord:{epoch:2,score:64,highestTile:32}},b);
  assert.equal(result.status,200);assert.equal(result.data.bottles['lab-flask'].record.score,64);
  assert.equal(result.data.bottles['lab-flask'].record.highestTile,32);
  assert.equal(result.data.bottles['lab-flask'].recordPersonal.score,64);
  assert.equal(result.data.bottles['lab-flask'].personal.score,64);
  result=await t.request('/api/achievements',old,b);
  assert.equal(result.data.bottles['lab-flask'].record.score,64,'An already-open client cannot reinstate the previous record');
  for(const flaskRecord of [{epoch:0,score:64,highestTile:32},{epoch:2,score:20004,highestTile:32},{epoch:2,score:65,highestTile:32}])
    assert.equal((await t.request('/api/achievements',{...old,flaskRecord},b)).status,400);
  const sent=await t.request('/api/record-message',{bottle:'lab-flask',message:'Fresh record'},b);
  assert.equal(sent.status,200);assert.match(t.emails[0].text,/Highest tile: 32/);
  assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('either bottle holder can email even when another player holds the overall record', async () => {
  const t=setup(),a=t.player(),b=t.player(),tie=t.player();
  await t.request('/api/achievements',{name:'Original champion',score:16364,highestTile:2048,bottles:{classic:{score:16364,highestTile:2048}}},a);
  const result=await t.request('/api/achievements',{name:'Flask champion',score:1024,highestTile:256,flaskRecord:{epoch:2,score:1024,highestTile:256},bottles:{'lab-flask':{score:1024,highestTile:256}}},b);
  assert.equal(result.data.isRecordHolder,false);assert.equal(result.data.bottles['lab-flask'].isRecordHolder,true);assert.equal(result.data.bottles.classic.isRecordHolder,false);
  const publicData=(await t.request('/api/achievements')).data;
  assert.equal(publicData.bottles['lab-flask'].isRecordHolder,false);assert.equal(JSON.stringify(publicData).includes(b.id),false);
  assert.equal((await t.request('/api/record-message',{bottle:'classic',message:'Wrong bottle'},b)).status,403);
  const sent=await t.request('/api/record-message',{bottle:'lab-flask',message:'A flask victory!',replyTo:'friend@example.com'},b);
  assert.equal(sent.status,200);assert.equal(sent.data.bottle,'lab-flask');assert.equal(t.emails.length,1);
  assert.equal(t.emails[0].to,'chem.xjtlu@gmail.com');assert.match(t.emails[0].subject,/Three-neck flask.*1024/);
  assert.match(t.emails[0].text,/Bottle: Three-neck flask/);assert.match(t.emails[0].text,/Highest tile: 256/);
  await t.request('/api/achievements',{name:'Tied',score:1024,highestTile:256,flaskRecord:{epoch:2,score:1024,highestTile:256},bottles:{'lab-flask':{score:1024,highestTile:256}}},tie);
  assert.equal((await t.request('/api/record-message',{bottle:'lab-flask',message:'Tied'},tie)).status,403);
  assert.equal((await t.request('/api/record-message',{bottle:'lab-flask',message:'Forged'},{...b,token:crypto.randomUUID()})).status,403);
  await t.request('/api/achievements',{name:'New champion',score:1028,highestTile:256,flaskRecord:{epoch:2,score:1028,highestTile:256},bottles:{'lab-flask':{score:1028,highestTile:256}}},tie);
  assert.equal((await t.request('/api/record-message',{bottle:'lab-flask',message:'Stale permission'},b)).status,403);
});

test('bottle email limits are independent and failed delivery releases only the selected claim', async () => {
  const t=setup(),a=t.player();
  await t.request('/api/achievements',{name:'Champion',score:2048,highestTile:1024,flaskRecord:{epoch:2,score:1024,highestTile:128},bottles:{classic:{score:2048,highestTile:1024},'lab-flask':{score:1024,highestTile:128}}},a);
  assert.equal((await t.request('/api/record-message',{bottle:'classic',message:'Original'},a)).status,200);
  assert.equal((await t.request('/api/record-message',{bottle:'classic',message:'Again'},a)).status,429);
  const send=t.env.EMAIL.send;t.env.EMAIL.send=async()=>{throw new Error('Provider failed');};
  assert.equal((await t.request('/api/record-message',{bottle:'lab-flask',message:'Flask'},a)).status,502);
  assert.equal(t.sql.prepare("SELECT COUNT(*) AS n FROM bottle_messages WHERE bottle='lab-flask'").get().n,0);
  t.env.EMAIL.send=send;
  assert.equal((await t.request('/api/record-message',{bottle:'lab-flask',message:'Retry'},a)).status,200);
  assert.equal((await t.request('/api/record-message',{message:'Overall'},a)).status,200);
  assert.equal(t.emails.length,3);
  for(const bottle of ['unknown',null,['classic'],{}])assert.equal((await t.request('/api/record-message',{bottle,message:'Invalid'},a)).status,400);
});

test('water bottles have independent records and champion message permissions',async()=>{
  const t=setup(),a=t.player();
  const result=await t.request('/api/achievements',{name:'Water champion',score:2048,highestTile:1024,bottles:{'classic-water':{score:2048,highestTile:1024},'lab-flask-water':{score:1024,highestTile:128}}},a);
  assert.equal(result.status,200);assert.equal(result.data.bottles.classic.record,null);assert.equal(result.data.bottles['lab-flask'].record,null);
  assert.equal(result.data.bottles['classic-water'].isRecordHolder,true);assert.equal(result.data.bottles['lab-flask-water'].personal.score,1024);
  for(const bottle of ['classic-water','lab-flask-water'])assert.equal((await t.request('/api/record-message',{bottle,message:'A water record!'},a)).status,200);
  assert.match(t.emails[0].subject,/Original bottle · water/);assert.match(t.emails[1].subject,/Three-neck flask · water/);
});

test('personal reset covers every dry-flask player and old epoch clients cannot restore scores',async()=>{
  const t=setup(),a=t.player(),b=t.player();
  const old={name:'Before reset',score:20000,highestTile:2048,bottles:{classic:{score:20000,highestTile:2048},'lab-flask':{score:13960,highestTile:2048},'lab-flask-water':{score:2336,highestTile:256}},flaskRecord:{epoch:2,score:13960,highestTile:2048}};
  await t.request('/api/achievements',old,a);await t.request('/api/achievements',old,b);
  const otherRecords=t.sql.prepare("SELECT * FROM bottle_records WHERE bottle_id <> 'lab-flask' ORDER BY bottle_id").all();
  t.sql.exec(readFileSync(new URL('../migrations/0007_reset_dry_flask_personal_scores.sql',import.meta.url),'utf8'));
  assert.equal(t.sql.prepare("SELECT COUNT(*) AS n FROM bottle_scores WHERE bottle_id='lab-flask' AND best_score<>0").get().n,0);
  assert.equal(t.sql.prepare("SELECT COUNT(*) AS n FROM bottle_scores WHERE bottle_id='lab-flask' AND highest_tile=2048").get().n,2);
  // An in-flight old Worker can finish writing its old tables during rollout.
  // Those tables cannot populate the current board or its personal scores.
  t.sql.prepare('INSERT INTO flask_record_scores VALUES (?,13960,2048,1)').run(a.id);
  t.sql.prepare("UPDATE bottle_scores SET best_score=13960 WHERE player_id=? AND bottle_id='lab-flask'").run(a.id);
  assert.equal((await t.request('/api/achievements')).data.bottles['lab-flask'].record,null);
  for(const player of [a,b]){
    const response=await t.request('/api/achievements',{...old,flaskRecord:{...old.flaskRecord,epoch:1}},player);
    assert.equal(response.status,200);assert.equal(response.data.bottles['lab-flask'].personal.score,0);
    assert.equal(response.data.bottles['lab-flask'].record,null);
    assert.equal(response.data.bottles.classic.personal.score,20000);assert.equal(response.data.bottles['lab-flask-water'].personal.score,2336);
  }
  const result=await t.request('/api/achievements',{...old,flaskRecord:{epoch:2,score:64,highestTile:32}},a);
  assert.equal(result.data.bottles['lab-flask'].personal.score,64,'Only fresh-epoch points count, even with a cached historical personal maximum in the payload');
  assert.equal(result.data.bottles['lab-flask'].record.score,64);
  assert.deepEqual(t.sql.prepare("SELECT * FROM bottle_records WHERE bottle_id <> 'lab-flask' ORDER BY bottle_id").all(),otherRecords);
  assert.equal(t.sql.prepare('SELECT MIN(best_score) AS score FROM players').get().score,20000);
});

test('water record migration preserves dry scores, first holders, and daily message history',()=>{
  const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON;');
  for(const migration of ['0001_achievements.sql','0002_bottle_records.sql','0003_import_existing_bottle_scores.sql','0004_bottle_record_messages.sql'])sql.exec(readFileSync(new URL('../migrations/'+migration,import.meta.url),'utf8'));
  sql.exec(`INSERT INTO players VALUES ('first','hash','First',2048,1024,1,1),('tie','hash2','Tie',2048,1024,1,1);
    INSERT INTO bottle_scores VALUES ('first','classic',2048,1024,1),('tie','classic',2048,1024,1);
    INSERT INTO bottle_messages VALUES ('message','first','classic',10,2048,'Existing note',NULL,'sent',1);`);
  sql.exec('BEGIN;'+readFileSync(new URL('../migrations/0005_water_bottle_records.sql',import.meta.url),'utf8')+'COMMIT;');
  assert.equal(sql.prepare("SELECT player_id FROM bottle_records WHERE bottle_id='classic'").get().player_id,'first');
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM bottle_scores').get().n,2);
  assert.equal(sql.prepare("SELECT message FROM bottle_messages WHERE id='message'").get().message,'Existing note');
  assert.throws(()=>sql.exec("INSERT INTO bottle_messages VALUES ('duplicate','first','classic',10,2048,'Again',NULL,'sent',1)"));
  sql.exec("INSERT INTO bottle_scores VALUES ('first','classic-water',128,32,2),('first','lab-flask-water',256,64,2)");
  assert.equal(sql.prepare("SELECT score FROM bottle_records WHERE bottle_id='lab-flask-water'").get().score,256);
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);sql.close();
});

test('new laboratory vessels keep independent scores, ties and message scopes',async()=>{
  const t=setup(),a=t.player(),b=t.player();
  const bottles={'separating-funnel':{score:512,highestTile:128},'conical-flask':{score:256,highestTile:64},'separating-funnel-water':{score:384,highestTile:64},'conical-flask-water':{score:192,highestTile:32},'lab-flask':{score:128,highestTile:32}};
  let result=await t.request('/api/achievements',{name:'Ada',score:512,highestTile:128,bottles,flaskRecord:{epoch:2,...bottles['lab-flask']}},a);
  assert.equal(result.status,200);
  for(const id of Object.keys(bottles)){assert.equal(result.data.bottles[id].record.score,bottles[id].score);assert.equal(result.data.bottles[id].personal.score,bottles[id].score);}
  result=await t.request('/api/achievements',{name:'Bob',score:512,highestTile:128,bottles:{'separating-funnel':bottles['separating-funnel']}},b);
  assert.equal(result.data.bottles['separating-funnel'].isRecordHolder,false);
  assert.equal((await t.request('/api/record-message',{bottle:'conical-flask',message:'A lovely flask!'},a)).status,200);
  assert.match(t.emails[0].subject,/Conical flask/);
  assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('vessel migration preserves old holders, messages and current dry-flask epoch',async()=>{
  const t=setup({beforeReset:true}),a=t.player();
  await t.request('/api/achievements',{name:'Old friend',score:1024,highestTile:256,bottles:{classic:{score:1024,highestTile:256}}},a);
  await t.request('/api/record-message',{bottle:'classic',message:'Keep my message'},a);
  for(const file of ['0006_reset_dry_flask_world_record.sql','0007_reset_dry_flask_personal_scores.sql'])t.sql.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
  await t.request('/api/achievements',{name:'Old friend',score:1024,highestTile:256,bottles:{'lab-flask':{score:64,highestTile:16}},flaskRecord:{epoch:2,score:64,highestTile:16}},a);
  const before={scores:t.sql.prepare('SELECT * FROM bottle_scores ORDER BY bottle_id').all(),records:t.sql.prepare('SELECT * FROM bottle_records ORDER BY bottle_id').all(),messages:t.sql.prepare('SELECT * FROM bottle_messages').all(),fresh:t.sql.prepare('SELECT * FROM flask_current_scores').all()};
  for(const migration of ['0008_laboratory_vessels.sql','0009_laboratory_water_vessels.sql']){
  t.sql.exec('BEGIN;'+readFileSync(new URL('../migrations/'+migration,import.meta.url),'utf8')+'COMMIT;');
  assert.deepEqual({scores:t.sql.prepare('SELECT * FROM bottle_scores ORDER BY bottle_id').all(),records:t.sql.prepare('SELECT * FROM bottle_records ORDER BY bottle_id').all(),messages:t.sql.prepare('SELECT * FROM bottle_messages').all(),fresh:t.sql.prepare('SELECT * FROM flask_current_scores').all()},before);
  }
  await t.request('/api/achievements',{name:'Old friend',score:1024,highestTile:256,bottles:{'lab-flask':{score:128,highestTile:32}},flaskRecord:{epoch:2,score:128,highestTile:32}},a);
  assert.equal((await t.request('/api/achievements')).data.bottles['lab-flask'].record.score,128);
});

test('water laboratory migration preserves dry vessel records and messages',async()=>{
  const t=setup({beforeReset:true}),a=t.player();await t.submit(a,1024,256,'Friend');
  for(const migration of ['0006_reset_dry_flask_world_record.sql','0007_reset_dry_flask_personal_scores.sql','0008_laboratory_vessels.sql'])t.sql.exec(readFileSync(new URL('../migrations/'+migration,import.meta.url),'utf8'));
  await t.request('/api/achievements',{name:'Friend',score:1024,highestTile:256,bottles:{'separating-funnel':{score:512,highestTile:128},'conical-flask':{score:256,highestTile:64}}},a);
  await t.request('/api/record-message',{bottle:'separating-funnel',message:'Keep my dry record'},a);
  const rows=()=>({scores:t.sql.prepare('SELECT * FROM bottle_scores ORDER BY bottle_id').all(),records:t.sql.prepare('SELECT * FROM bottle_records ORDER BY bottle_id').all(),messages:t.sql.prepare('SELECT * FROM bottle_messages').all()});
  const before=rows();t.sql.exec('BEGIN;'+readFileSync(new URL('../migrations/0009_laboratory_water_vessels.sql',import.meta.url),'utf8')+'COMMIT;');assert.deepEqual(rows(),before);
  const result=await t.request('/api/achievements',{name:'Friend',score:1024,highestTile:256,bottles:{'separating-funnel-water':{score:128,highestTile:32},'conical-flask-water':{score:64,highestTile:16}}},a);
  assert.equal(result.status,200);assert.equal(result.data.bottles['separating-funnel'].record.score,512);assert.equal(result.data.bottles['separating-funnel-water'].record.score,128);
  assert.equal(result.data.bottles['conical-flask'].record.score,256);assert.equal(result.data.bottles['conical-flask-water'].record.score,64);
  assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('top five ranks every board, keeps tied champion first, updates names and exposes no identities',async()=>{
  const t=setup(),ids=['classic','lab-flask','classic-water','lab-flask-water','separating-funnel','conical-flask','separating-funnel-water','conical-flask-water'];
  const empty=(await t.request('/api/achievements')).data;assert.deepEqual(empty.leaderboard,[]);for(const id of ids)assert.deepEqual(empty.bottles[id].leaderboard,[]);
  const players=Array.from({length:7},()=>t.player());players[0].id='ffffffff-ffff-4fff-bfff-ffffffffffff';players[1].id='00000000-0000-4000-8000-000000000001';
  const scores=[1024,1024,768,512,256,128,0],names=['First','Tied','Third','Fourth','Fifth','Sixth','No score'];
  const payload=(i,score=scores[i],name=names[i])=>({name,score,highestTile:256,bottles:Object.fromEntries(ids.map(id=>[id,{score,highestTile:256}])),flaskRecord:{epoch:2,score,highestTile:256}});
  for(let i=0;i<players.length;i++)assert.equal((await t.request('/api/achievements',payload(i),players[i])).status,200);
  for(const table of ['players','bottle_scores','flask_current_scores'])t.sql.exec(`UPDATE ${table} SET best_at=1`);
  let result=(await t.request('/api/achievements')).data;
  for(const board of [result,...ids.map(id=>result.bottles[id])]){
    assert.deepEqual(board.leaderboard.map(r=>r.name),names.slice(0,5));assert.deepEqual(board.leaderboard.map(r=>r.rank),[1,2,3,4,5]);
    assert.equal(board.leaderboard[0].name,board.record.name);assert.ok(board.leaderboard.every(r=>!r.isYou));
  }
  for(const player of players){assert.ok(!JSON.stringify(result).includes(player.id));assert.ok(!JSON.stringify(result).includes(player.token));}
  result=(await t.request('/api/achievements',payload(1,1024,'Renamed'),players[1])).data;
  assert.equal(result.leaderboard[1].name,'Renamed');assert.equal(result.leaderboard[1].isYou,true);assert.equal(result.leaderboard[0].isYou,false);
  result=(await t.request('/api/achievements',payload(5,4096),players[5])).data;
  for(const board of [result,...ids.map(id=>result.bottles[id])]){assert.equal(board.leaderboard[0].name,'Sixth');assert.equal(board.leaderboard[0].score,4096);assert.equal(board.leaderboard.length,5);}
  result=(await t.request('/api/achievements',payload(5,4),players[5])).data;assert.equal(result.leaderboard[0].score,4096);
});

test('dry flask top five uses only current epoch scores while retaining wet and overall history',async()=>{
  const t=setup(),fresh=t.player(),old=t.player();
  await t.request('/api/achievements',{name:'Fresh',score:128,highestTile:32,bottles:{'lab-flask':{score:128,highestTile:32}},flaskRecord:{epoch:2,score:128,highestTile:32}},fresh);
  await t.request('/api/achievements',{name:'Historical',score:8192,highestTile:2048,bottles:{'lab-flask':{score:8192,highestTile:2048},'lab-flask-water':{score:8192,highestTile:2048}},flaskRecord:{epoch:1,score:8192,highestTile:2048}},old);
  t.sql.prepare("UPDATE bottle_scores SET best_score=8192 WHERE player_id=? AND bottle_id='lab-flask'").run(old.id);
  t.sql.prepare('INSERT INTO flask_record_scores VALUES (?,?,?,?)').run(old.id,8192,2048,1);
  const result=(await t.request('/api/achievements')).data;
  assert.equal(result.leaderboard[0].name,'Historical');assert.equal(result.bottles['lab-flask-water'].leaderboard[0].name,'Historical');
  assert.deepEqual(result.bottles['lab-flask'].leaderboard,[{rank:1,name:'Fresh',score:128,highestTile:32,isYou:false}]);
});

test('Three Combine has independent identities, points, milestones and top-five boards',async()=>{
 const t=setup(),a=t.player(),b=t.player();await t.submit(a,4096,2048,'Two champion');
 let result=await t.request('/api/achievements?merge=three');assert.equal(result.status,200);assert.equal(result.data.mergeMode,'three');assert.equal(result.data.highestTile,1);assert.deepEqual(result.data.leaderboard,[]);
 const payload=(name,score,tile)=>({name,score,highestTile:tile,bottles:{classic:{score,highestTile:tile}}});
 result=await t.request('/api/achievements?merge=three',payload('Triple champion',2187,2187),a);assert.equal(result.status,200);assert.equal(result.data.record.score,2187);assert.equal(result.data.milestone,2187);assert.equal(result.data.reachedMilestone,1);
 await t.request('/api/achievements?merge=three',payload('Triple second',81,27),b);
 result=await t.request('/api/achievements?merge=three');assert.deepEqual(result.data.leaderboard.map(r=>r.score),[2187,81]);assert.equal(result.data.bottles.classic.record.name,'Triple champion');
 result=await t.request('/api/achievements');assert.equal(result.data.record.name,'Two champion');assert.equal(result.data.record.score,4096);assert.equal(result.data.reached2048,1);
 assert.equal((await t.request('/api/achievements?merge=three',payload('Bad two value',4,4),a)).status,400);
 assert.equal((await t.request('/api/achievements',payload('Bad triple value',81,27),a)).status,400);
 assert.equal((await t.request('/api/record-message?merge=three',{bottle:'classic',message:'Three is lovely'},a)).status,200);assert.match(t.emails[0].subject,/Three Combine/);
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('adding Three Combine leaves every original identity, best and holder intact',async()=>{
 const t=setup({beforeThree:true}),a=t.player();
 await t.request('/api/achievements',{name:'Keep my original record',score:4096,highestTile:2048,bottles:{classic:{score:4096,highestTile:2048}}},a);
 const tables=['players','world_record','bottle_scores','bottle_records','record_messages','bottle_messages','flask_current_scores'];
 const rows=()=>Object.fromEntries(tables.map(table=>[table,t.sql.prepare('SELECT * FROM '+table+' ORDER BY 1,2').all()]));
 const before=rows();t.sql.exec('BEGIN;'+readFileSync(new URL('../migrations/0010_three_combine.sql',import.meta.url),'utf8')+readFileSync(new URL('../migrations/0011_three_combine_fresh_achievements.sql',import.meta.url),'utf8')+'COMMIT;');assert.deepEqual(rows(),before);
 assert.equal((await t.request('/api/achievements')).data.record.score,4096);assert.equal((await t.request('/api/achievements?merge=three')).data.record,null);
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('Three Combine fresh boards preserve Two records and archived zzz records while rejecting stale clients',async()=>{
 const t=setup({beforeFresh:true}),a=t.player();await t.submit(a,4096,2048,'Two champion');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(a.token))),n=>n.toString(16).padStart(2,'0')).join('');
 t.sql.prepare('INSERT INTO three_players (id,token_hash,name,best_score,highest_tile,best_at,created_at) VALUES (?,?,?,?,?,?,?)').run(a.id,hash,'zzz',65610,6561,1,1);
 for(const bottle of ['classic','lab-flask','classic-water','lab-flask-water','separating-funnel','conical-flask','separating-funnel-water','conical-flask-water'])t.sql.prepare('INSERT INTO three_bottle_scores VALUES (?,?,?,?,?)').run(a.id,bottle,65610,6561,1);
 t.sql.prepare('INSERT INTO three_flask_current_scores VALUES (?,?,?,?)').run(a.id,65610,6561,1);
 const tables=['players','world_record','bottle_scores','bottle_records','flask_current_scores','record_messages','bottle_messages',...['players','world_record','bottle_scores','bottle_records','flask_current_scores','record_messages','bottle_messages'].map(t=>'three_'+t)];
 const rows=()=>Object.fromEntries(tables.map(table=>[table,t.sql.prepare('SELECT * FROM '+table+' ORDER BY 1,2').all()]));const before=rows();
 t.sql.exec('BEGIN;'+readFileSync(new URL('../migrations/0011_three_combine_fresh_achievements.sql',import.meta.url),'utf8')+'COMMIT;');assert.deepEqual(rows(),before);
 let result=(await t.request('/api/achievements?merge=three')).data;assert.equal(result.announcement.expiresAt-result.announcement.publishedAt,172800000);assert.equal(result.achievementEpoch,2);assert.equal(result.record,null);assert.equal(result.reachedMilestone,0);assert.equal(result.highestTile,1);
 for(const b of Object.values(result.bottles)){assert.equal(b.record,null);assert.deepEqual(b.leaderboard,[]);}
 assert.equal(t.sql.prepare('SELECT name FROM three_v2_players WHERE id=?').get(a.id).name,'zzz');
 assert.equal((await t.request('/api/achievements')).data.record.score,4096);
 const old={name:'zzz',score:65610,highestTile:6561,bottles:{classic:{score:65610,highestTile:6561}}};
 const stale=await worker.fetch(new Request('https://game.example/api/achievements?merge=three',{method:'POST',headers:{'Content-Type':'application/json','X-Player-Id':a.id,Authorization:'Bearer '+a.token},body:JSON.stringify(old)}),t.env);assert.equal(stale.status,409);
 assert.equal((await t.request('/api/achievements?merge=three',{...old,achievementEpoch:1},a)).status,409);
 assert.equal((await t.request('/api/record-message?merge=three',{message:'old record',achievementEpoch:1},a)).status,409);
 result=await t.request('/api/achievements?merge=three',{name:'zzz',score:9,highestTile:9,bottles:{classic:{score:9,highestTile:9}}},a);assert.equal(result.status,200);assert.equal(result.data.record.score,9);
 assert.equal((await t.request('/api/achievements?merge=three',{name:'Hijack',score:27,highestTile:27},{id:a.id,token:crypto.randomUUID()})).status,403);
 assert.deepEqual(rows(),before);assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('milestone totals count repeated creations independently of unique players and survive retries, restarts and tab races',async()=>{
 const t=setup(),a=t.player(),b=t.player(),run=crypto.randomUUID(),next=crypto.randomUUID();
 const payload=(runs)=>({name:'Friend',score:4096,highestTile:2048,milestoneRuns:runs});
 let r=await t.request('/api/achievements',payload({[run]:1}),a);
 assert.equal(r.status,200);assert.equal(r.data.totalMilestones,1);assert.equal(r.data.reached2048,1);
 assert.ok(r.data.milestoneTrackingSince>0);
 r=await t.request('/api/achievements',payload({[run]:2}),a);
 assert.equal(r.data.totalMilestones,2);assert.equal(r.data.reached2048,1);
 await Promise.all([t.request('/api/achievements',payload({[run]:2}),a),t.request('/api/achievements',payload({[run]:1}),a)]);
 r=await t.request('/api/achievements',payload({[next]:3}),a);assert.equal(r.data.totalMilestones,5);assert.equal(r.data.reached2048,1);
 r=await t.submit(a,0,2);assert.equal(r.data.totalMilestones,5,'old clients and a fresh round cannot reduce totals');
 r=await t.request('/api/achievements',payload({[run]:2}),b);assert.equal(r.data.totalMilestones,7);assert.equal(r.data.reached2048,2);
 const forged=await t.request('/api/achievements',payload({[next]:99}),{...a,token:crypto.randomUUID()});assert.equal(forged.status,403);
 const publicSummary=(await t.request('/api/achievements')).data;
 assert.equal(publicSummary.totalMilestones,7);assert.equal(JSON.stringify(publicSummary).includes(run),false);assert.equal(JSON.stringify(publicSummary).includes(a.id),false);
 assert.equal((await t.request('/api/achievements?merge=three')).data.totalMilestones,0);
 r=await t.request('/api/achievements?merge=three',{name:'Triple',score:2187,highestTile:2187,milestoneRuns:{[run]:2}},a);
 assert.equal(r.status,200);assert.equal(r.data.totalMilestones,2);assert.equal(r.data.reachedMilestone,1);
 assert.equal((await t.request('/api/achievements')).data.totalMilestones,7);
 assert.equal((await t.request('/api/achievements?merge=three',{name:'Old',score:2187,highestTile:2187,achievementEpoch:1,milestoneRuns:{[run]:50}},a)).status,409);
 assert.equal((await t.request('/api/achievements?merge=three')).data.totalMilestones,2);
});

test('invalid milestone batches make no player or total changes',async()=>{
 const t=setup(),a=t.player(),run=crypto.randomUUID(),payload={name:'Valid',score:2048,highestTile:2048};
 for(const milestoneRuns of [null,[],3,'bad',{bad:1},{[run]:0},{[run]:-1},{[run]:1.5},{[run]:1000001},Object.fromEntries(Array.from({length:51},()=>[crypto.randomUUID(),1]))]){
  assert.equal((await t.request('/api/achievements',{...payload,milestoneRuns},a)).status,400);
 }
 assert.equal((await t.request('/api/achievements',{...payload,highestTile:1024,milestoneRuns:{[run]:1}},a)).status,400);
 assert.equal(t.sql.prepare('SELECT COUNT(*) AS n FROM players').get().n,0);
 assert.equal(t.sql.prepare('SELECT COUNT(*) AS n FROM milestone_runs').get().n,0);
});

test('adding totals preserves every existing board and starts with no invented historical merges',async()=>{
 const t=setup({beforeTotals:true}),a=t.player();
 for(const prefix of ['', 'three_v2_'])t.sql.prepare(`INSERT INTO ${prefix}players (id,token_hash,name,best_score,highest_tile,best_at,created_at) VALUES (?,?,?,?,?,?,?)`).run(a.id,'hash','Keep me',prefix?2187:4096,prefix?2187:2048,1,1);
 const tables=['players','world_record','bottle_scores','bottle_records','flask_current_scores','three_v2_players','three_v2_world_record','three_v2_bottle_scores','three_v2_bottle_records'];
 const snapshot=()=>Object.fromEntries(tables.map(name=>[name,t.sql.prepare('SELECT * FROM '+name+' ORDER BY 1').all()])),before=snapshot();
 t.sql.exec(readFileSync(new URL('../migrations/0012_milestone_totals.sql',import.meta.url),'utf8'));
 assert.deepEqual(snapshot(),before);
 for(const mode of ['two','three']){const r=await t.request('/api/achievements?merge='+mode);assert.equal(r.status,200);assert.equal(r.data.totalMilestones,0);assert.equal(r.data.reachedMilestone,1);assert.equal(r.data.record.name,'Keep me');}
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('official Two water-conical reset clears all personal ranks and rejects pre-reset uploads without touching other boards',async()=>{
 const t=setup(),a=t.player(),b=t.player(),id='conical-flask-water';
 const payload=(score=400)=>({name:'Conical friend',score,highestTile:2048,bottles:{[id]:{score,highestTile:2048},'conical-flask':{score:80,highestTile:32}}});
 await t.request('/api/achievements',payload(400),a);await t.request('/api/achievements',payload(800),b);
 await t.request('/api/achievements?merge=three',{name:'Triple friend',score:81,highestTile:27,bottles:{[id]:{score:81,highestTile:27}}},a);
 const allTables=()=>t.sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('bottle_scores','bottle_records','water_conical_current_scores') ORDER BY name").all().map(({name})=>[name,t.sql.prepare('SELECT * FROM '+name).all()]);
 const otherTables=allTables(),otherScores=t.sql.prepare('SELECT * FROM bottle_scores WHERE bottle_id<>? ORDER BY player_id,bottle_id').all(id);
 t.sql.exec(readFileSync(new URL('../operations/reset-official-water-conical-two.sql',import.meta.url),'utf8'));
 assert.deepEqual(allTables(),otherTables);assert.deepEqual(t.sql.prepare('SELECT * FROM bottle_scores WHERE bottle_id<>? ORDER BY player_id,bottle_id').all(id),otherScores);
 const official=(data,player=a)=>t.request('/api/achievements',data,player,{},'squish.chemisgreat.online');
 let result=await official(payload(800));assert.equal(result.status,200);
 assert.deepEqual(result.data.bottles[id].leaderboard,[]);assert.equal(result.data.bottles[id].record,null);assert.equal(result.data.bottles[id].personal.score,0);assert.equal(result.data.bottles[id].personal.highestTile,2);assert.equal(result.data.bottles[id].recordEpoch,2);
 assert.equal(result.data.bottles['conical-flask'].personal.score,80);assert.equal(result.data.personal.score,800);assert.equal(result.data.reached2048,2);
 // A request still running on the old Worker can touch only the legacy store.
 t.sql.prepare('INSERT INTO bottle_scores VALUES(?,?,?,?,?)').run(a.id,id,1200,2048,Date.now());
 result=await official(undefined);assert.equal(result.data.bottles[id].record,null);assert.deepEqual(result.data.bottles[id].leaderboard,[]);
 const fresh={name:'Fresh friend',score:800,highestTile:2048,bottles:{[id]:{score:40,highestTile:16}},waterConicalRecord:{epoch:2,score:40,highestTile:16}};
 result=await official(fresh);assert.equal(result.status,200);assert.equal(result.data.bottles[id].record.score,40);assert.equal(result.data.bottles[id].personal.score,40);assert.equal(result.data.bottles[id].personal.highestTile,16);assert.equal(result.data.bottles[id].isRecordHolder,true);
 result=await official({...fresh,waterConicalRecord:{epoch:2,score:20,highestTile:8}},b);assert.equal(result.data.bottles[id].leaderboard.length,2);assert.equal(result.data.bottles[id].leaderboard[0].score,40);
 result=await official(payload(1600));assert.equal(result.data.bottles[id].record.score,40);assert.equal(result.data.bottles[id].personal.score,40);
 assert.equal((await official({...fresh,waterConicalRecord:{epoch:1,score:40,highestTile:16}})).status,400);
 assert.equal((await official({...fresh,waterConicalRecord:{epoch:2,score:44,highestTile:16}})).status,400);
 const triple=await t.request('/api/achievements?merge=three',undefined,undefined,{},'squish.chemisgreat.online');assert.equal(triple.data.bottles[id].record.score,81);assert.equal(triple.data.bottles[id].recordEpoch,undefined);
});

test('additive water-conical schema and new API preserve the test site records',async()=>{
 const t=setup(),a=t.player(),id='conical-flask-water';
 const result=await t.request('/api/achievements',{name:'Test friend',score:400,highestTile:128,bottles:{[id]:{score:400,highestTile:128}}},a,{},'squish-test.chemisgreat.online');
 assert.equal(result.status,200);assert.equal(result.data.bottles[id].record.score,400);assert.equal(result.data.bottles[id].personal.score,400);assert.equal(result.data.bottles[id].recordEpoch,undefined);assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM water_conical_current_scores').get().n,0);
});

test('cat paw cup has separate scores, champions and messages in both combine modes',async()=>{
 const t=setup(),a=t.player(),b=t.player();
 for(const mode of ['two','three']){
  const score=mode==='three'?2187:2048,tile=score,path='/api/achievements?merge='+mode;
  const r=await t.request(path,{name:'Paw friend',score,highestTile:tile,bottles:{'cat-paw-cup':{score,highestTile:tile},classic:{score,highestTile:tile}}},a);
  assert.equal(r.status,200);assert.equal(r.data.bottles['cat-paw-cup'].personal.score,score);
  assert.equal(r.data.bottles['cat-paw-cup'].isRecordHolder,true);
  assert.equal((await t.request('/api/record-message?merge='+mode,{bottle:'cat-paw-cup',message:'Little paw!'},a)).status,200);
  const higher=score*2;
  const next=await t.request(path,{name:'Next paw friend',score:higher,highestTile:tile,bottles:{'cat-paw-cup':{score:higher,highestTile:tile}}},b);
  assert.equal(next.status,200);assert.equal(next.data.bottles['cat-paw-cup'].record.score,higher);
  const previous=await t.request(path,{name:'Paw friend',score,highestTile:tile},a);
  assert.equal(previous.data.bottles['cat-paw-cup'].isRecordHolder,false);
  assert.equal(previous.data.bottles.classic.isRecordHolder,true);
 }
});

test('cat paw migration preserves every historical row, champion, index, trigger and season',()=>{
 const t=setup({beforePaw:true}),db=t.sql;
 // Seed old and current stores, including tie holders and message claims.
 for(const prefix of ['', 'three_', 'three_v2_']){
  const start=prefix?1:2;
  db.prepare(`INSERT INTO ${prefix}players VALUES(?,?,?,?,?,?,?)`).run('paw-migration-'+prefix,'hash','Old friend',2048,start,100,80);
  const id='paw-migration-'+prefix;
  db.prepare(`INSERT INTO ${prefix}bottle_scores VALUES(?,?,?,?,?)`).run(id,'classic',2048,start,100);
  db.prepare(`INSERT INTO ${prefix}bottle_messages VALUES(?,?,?,?,?,?,?,?,?)`).run(id,id,'classic',7,2048,'Hello',null,'sent',100);
 }
 const snapshot=()=>Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({name})=>[name,db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all()]));
 const before=snapshot();
 const objects=()=>db.prepare("SELECT type,name,sql FROM sqlite_master WHERE type IN ('index','trigger','view') AND sql IS NOT NULL ORDER BY type,name").all();
 const beforeObjects=objects();
 db.exec('PRAGMA foreign_keys=ON; BEGIN');
 db.exec(readFileSync(new URL('../migrations/0014_cat_paw_cup.sql',import.meta.url),'utf8'));
 db.exec('COMMIT');
 assert.deepEqual(snapshot(),before);assert.deepEqual(objects(),beforeObjects);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 for(const prefix of ['', 'three_', 'three_v2_']){
  const id='paw-migration-'+prefix;
  db.prepare(`INSERT INTO ${prefix}bottle_scores VALUES(?,?,?,?,?)`).run(id,'cat-paw-cup',4096,prefix?3:4,200);
  assert.equal(db.prepare(`SELECT score FROM ${prefix}bottle_records WHERE bottle_id='cat-paw-cup'`).get().score,4096);
 }
});

test('the paw table upgrade retains the active official water-conical season and rejects stale legacy scores',async()=>{
 const t=setup({beforePaw:true}),a=t.player(),sql=t.sql;
 const fence=readFileSync(new URL('../scripts/preserve-official-water-conical-season.sql',import.meta.url),'utf8');
 sql.exec(fence);
 const official=data=>t.request('/api/achievements',data,a,{},'squish.chemisgreat.online');
 const fresh=await official({name:'Season friend',score:400,highestTile:64,bottles:{classic:{score:400,highestTile:64},'conical-flask-water':{score:400,highestTile:64}},waterConicalRecord:{epoch:2,score:400,highestTile:64}});
 assert.equal(fresh.status,200);
 const snapshot=()=>Object.fromEntries(sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(({name})=>[name,sql.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all()]));
 const before=snapshot();
 sql.exec(readFileSync(new URL('../migrations/0014_cat_paw_cup.sql',import.meta.url),'utf8'));
 sql.exec(fence);
 assert.deepEqual(snapshot(),before);
 const stale=await official({name:'Season friend',score:1600,highestTile:256,bottles:{'conical-flask-water':{score:1600,highestTile:256},'cat-paw-cup':{score:1600,highestTile:256}}});
 assert.equal(stale.status,200);assert.equal(stale.data.bottles['conical-flask-water'].record.score,400);
 assert.equal(stale.data.bottles['conical-flask-water'].personal.score,400);
 assert.equal(stale.data.bottles['cat-paw-cup'].record.score,1600);
 assert.equal(stale.data.bottles.classic.record.score,400);
});

async function loginPair(t,name='Older'){
 const profiles={two:t.player(),three:t.player()};
 for(const mode of ['two','three']){
  const three=mode==='three',score=three?2187:2048,highestTile=three?2187:2048;
  assert.equal((await t.request('/api/achievements'+(three?'?merge=three':''),{name:name+' '+mode,score,highestTile,bottles:{classic:{score,highestTile}}},profiles[mode])).status,200);
 }
 const registration=await t.request('/api/player-code',{profiles});
 assert.equal(registration.status,200,JSON.stringify(registration.data));
 return {profiles:registration.data.profiles,code:registration.data.code};
}
test('one private 11-character code restores both rules and registration is retry-safe',async()=>{
 const t=setup(),a=await loginPair(t);
 assert.match(a.code,/^[A-Z0-9]{11}$/);
 const retry=await t.request('/api/player-code',{profiles:a.profiles});
 assert.equal(retry.data.code,a.code);
 assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM player_accounts').get().n,1);
 const board=await t.request('/api/achievements');
 assert.ok(!JSON.stringify(board.data).includes(a.code));
 assert.ok(!JSON.stringify(board.data).includes(a.profiles.two.token));
 assert.equal((await t.request('/api/player-code',{profiles:{...a.profiles,two:{...a.profiles.two,token:crypto.randomUUID()}}})).status,403);
});
test('older code merges both modes, keeps older names and champions, deduplicates milestones and retires current code',async()=>{
 const t=setup(),old=await loginPair(t),current=await loginPair(t,'Newer');
 for(const mode of ['two','three']){
  const three=mode==='three',score=three?6561:8192,highestTile=three?6561:4096;
  assert.equal((await t.request('/api/achievements'+(three?'?merge=three':''),{name:'Newer '+mode,score,highestTile,bottles:{classic:{score,highestTile},'cat-paw-cup':{score,highestTile}},milestoneRuns:{'a0b1c2d3-1234-4567-89ab-123456789abc':3}},current.profiles[mode])).status,200);
 }
 for(const mode of ['two','three'])t.sql.prepare('INSERT INTO milestone_runs VALUES(?,?,?,?,?)').run(mode,mode==='three'?2:1,old.profiles[mode].id,'a0b1c2d3-1234-4567-89ab-123456789abc',2);
 const result=await t.request('/api/player-code',{profiles:current.profiles,code:old.code.toLowerCase()});
 assert.equal(result.status,200,JSON.stringify(result.data));
 assert.equal(result.data.code,old.code);
 for(const mode of ['two','three']){
  assert.equal(result.data.profiles[mode].name,'Older '+mode);
  const board=await t.request('/api/achievements'+(mode==='three'?'?merge=three':''),{name:result.data.profiles[mode].name,score:0,highestTile:mode==='three'?1:2},result.data.profiles[mode]);
  assert.equal(board.status,200,JSON.stringify(board.data));
  assert.equal(board.data.personal.score,mode==='three'?6561:8192);
  assert.equal(board.data.bottles['cat-paw-cup'].personal.score,mode==='three'?6561:8192);
  assert.equal(board.data.bottles.classic.isRecordHolder,true);
  assert.equal(board.data.totalMilestones,3);
  assert.equal(board.data.reachedMilestone,1);
  assert.equal(board.data.bottles.classic.leaderboard.length,1);
  const retired=await t.request('/api/achievements'+(mode==='three'?'?merge=three':''),{name:'Newer',score:0,highestTile:mode==='three'?1:2},current.profiles[mode]);
  assert.equal(retired.status,409);
 }
 assert.equal((await t.request('/api/player-code',{profiles:current.profiles,code:old.code})).status,200,'Lost login responses can retry');
 assert.equal((await t.request('/api/player-code',{profiles:old.profiles,code:current.code})).status,404);
 assert.equal((await t.request('/api/player-code',{profiles:current.profiles})).status,409,'Retired identities cannot create a new code');
 assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM player_accounts').get().n,1);
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});
test('merges honor corrected dry-flask records instead of reviving historical scores',async()=>{
 const t=setup(),a=await loginPair(t),b=await loginPair(t,'Newer');
 const payload=score=>({name:'Dimman',score,highestTile:2048,bottles:{'lab-flask':{score,highestTile:2048}},flaskRecord:{epoch:2,score,highestTile:2048}});
 await t.request('/api/achievements',payload(20840),b.profiles.two);
 t.sql.exec(correctionSQL(b.profiles.two.id,20840,19420));
 const result=await t.request('/api/player-code',{profiles:b.profiles,code:a.code});
 assert.equal(result.status,200,JSON.stringify(result.data));
 const board=await t.request('/api/achievements',{name:'Older two',score:0,highestTile:2},result.data.profiles.two);
 assert.equal(board.data.bottles['lab-flask'].record.score,19420);
 assert.equal(board.data.bottles['lab-flask'].personal.score,19420);
 assert.equal(board.data.personal.score,20840);
 assert.ok(board.data.bottles['lab-flask'].correctionRevision>0);
});
test('invalid codes preserve the current account and attempts are rate limited',async()=>{
 const t=setup(),a=await loginPair(t);
 for(let i=0;i<20;i++)assert.equal((await t.request('/api/player-code',{profiles:a.profiles,code:'ZZZZZZZZZZ'})).status,404);
 assert.equal((await t.request('/api/player-code',{profiles:a.profiles,code:a.code})).status,429);
 assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM player_accounts').get().n,1);
});

test('a failed merge rolls back scores, record holders and both codes together',async()=>{
 const t=setup(),a=await loginPair(t),b=await loginPair(t,'Newer');
 const before=JSON.stringify(t.sql.prepare('SELECT * FROM players ORDER BY id').all());
 const batch=t.env.ACHIEVEMENTS.batch;
 t.env.ACHIEVEMENTS.batch=statements=>batch([...statements.slice(0,8),t.env.ACHIEVEMENTS.prepare('SELECT nonexistent_merge_column'),...statements.slice(8)]);
 const result=await t.request('/api/player-code',{profiles:b.profiles,code:a.code});
 assert.equal(result.status,500);
 assert.equal(JSON.stringify(t.sql.prepare('SELECT * FROM players ORDER BY id').all()),before);
 assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM player_accounts').get().n,2);
 assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM retired_players').get().n,0);
 assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM player_merge_guards').get().n,0);
});
test('retired score guards stop already-open legacy clients from resurrecting a merged player',async()=>{
 const t=setup(),a=await loginPair(t),b=await loginPair(t,'Newer');
 assert.equal((await t.request('/api/player-code',{profiles:b.profiles,code:a.code})).status,200);
 for(const [mode,prefix] of [['two',''],['three','three_v2_']]){
  const id=b.profiles[mode].id,start=mode==='two'?2:1;
  t.sql.prepare(`UPDATE ${prefix}players SET best_score=99999,highest_tile=99999 WHERE id=?`).run(id);
  t.sql.prepare(`INSERT INTO ${prefix}bottle_scores VALUES(?,'classic',99999,99999,1)`).run(id);
  t.sql.prepare(`INSERT INTO ${prefix}flask_current_scores VALUES(?,99999,99999,1)`).run(id);
  t.sql.prepare('INSERT INTO milestone_runs VALUES(?,2,?,?,9)').run(mode,id,crypto.randomUUID());
  assert.equal(t.sql.prepare(`SELECT highest_tile FROM ${prefix}players WHERE id=?`).get(id).highest_tile,start);
  assert.equal(t.sql.prepare(`SELECT COUNT(*) n FROM ${prefix}bottle_scores WHERE player_id=?`).get(id).n,0);
  assert.equal(t.sql.prepare('SELECT COUNT(*) n FROM milestone_runs WHERE player_id=?').get(id).n,0);
 }
});

test('code merging preserves active water-conical season progress without restoring legacy records',async()=>{
 const t=setup(),a=await loginPair(t),b=await loginPair(t,'Newer'),id='conical-flask-water';
 for(const account of [a,b])await t.request('/api/achievements',{name:'Legacy',score:8192,highestTile:2048,bottles:{[id]:{score:8192,highestTile:2048}}},account.profiles.two);
 t.sql.exec(readFileSync(new URL('../operations/reset-official-water-conical-two.sql',import.meta.url),'utf8'));
 for(const [account,score] of [[a,40],[b,80]]){
  const data={name:account===a?'Older two':'Newer two',score:8192,highestTile:2048,bottles:{[id]:{score,highestTile:16}},waterConicalRecord:{epoch:2,score,highestTile:16}};
  assert.equal((await t.request('/api/achievements',data,account.profiles.two,{},'squish.chemisgreat.online')).status,200);
 }
 const result=await t.request('/api/player-code',{profiles:b.profiles,code:a.code},undefined,{},'squish.chemisgreat.online');
 assert.equal(result.status,200,JSON.stringify(result.data));
 const board=await t.request('/api/achievements',{name:'Older two',score:0,highestTile:2},result.data.profiles.two,{},'squish.chemisgreat.online');
 assert.equal(board.status,200);
 assert.equal(board.data.bottles[id].personal.score,80);
 assert.equal(board.data.bottles[id].record.score,80);
 assert.equal(board.data.bottles[id].personal.highestTile,16);
 assert.equal(board.data.bottles[id].leaderboard.length,1);
});

test('the follow-up schema preserves early codes and recovers their original derived credentials',async()=>{
 const t=setup({beforeCodeUpgrade:true}),code='ABCDEFG234',profiles={};
 for(const mode of ['two','three']){
  const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`squish-player:${mode}:${code}`))),n=>n.toString(16).padStart(2,'0')).join('');
  const token=`${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
  profiles[mode]={id:crypto.randomUUID(),token};
  const r=await t.request('/api/achievements'+(mode==='three'?'?merge=three':''),{name:'Original '+mode,score:0,highestTile:mode==='three'?1:2},profiles[mode]);
  assert.equal(r.status,200);
 }
 t.sql.prepare('INSERT INTO player_accounts(code,two_id,three_id,created_at) VALUES(?,?,?,123)').run(code,profiles.two.id,profiles.three.id);
 const before=t.sql.prepare('SELECT code,two_id,three_id,created_at FROM player_accounts').all();
 t.sql.exec(readFileSync(new URL('../migrations/0017_player_code_credentials.sql',import.meta.url),'utf8'));
 assert.deepEqual(t.sql.prepare('SELECT code,two_id,three_id,created_at FROM player_accounts').all(),before);
 t.sql.exec(readFileSync(new URL('../migrations/0018_eleven_character_codes.sql',import.meta.url),'utf8'));
 const current=await loginPair(t,'Newer');
 const recovered=await t.request('/api/player-code',{profiles:current.profiles,code});
 assert.equal(recovered.status,200,JSON.stringify(recovered.data));
 assert.equal(recovered.data.code,code+'X');
 for(const mode of ['two','three']){
  assert.equal(recovered.data.profiles[mode].token,profiles[mode].token);
  assert.equal(recovered.data.profiles[mode].name,'Original '+mode);
 }
 const row=t.sql.prepare('SELECT * FROM player_accounts WHERE code=?').get(code+'X');
 assert.equal(row.two_token,profiles.two.token);assert.equal(row.three_token,profiles.three.token);
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('eleven-character migration preserves old accounts and remembers their ten-character login aliases',async()=>{
 const t=setup({beforeCodeUpgrade:true}),profiles={two:t.player(),three:t.player()},code='ABCDEF2345';
 for(const mode of ['two','three'])await t.request('/api/achievements'+(mode==='three'?'?merge=three':''),{name:'Existing '+mode,score:mode==='three'?2187:2048,highestTile:mode==='three'?2187:2048},profiles[mode]);
 t.sql.exec(readFileSync(new URL('../migrations/0017_player_code_credentials.sql',import.meta.url),'utf8'));
 t.sql.prepare('INSERT INTO player_accounts(code,two_id,three_id,created_at,two_token,three_token) VALUES(?,?,?,99,?,?)').run(code,profiles.two.id,profiles.three.id,profiles.two.token,profiles.three.token);
 const before=['players','three_v2_players'].map(table=>t.sql.prepare('SELECT * FROM '+table+' ORDER BY id').all());
 t.sql.exec(readFileSync(new URL('../migrations/0018_eleven_character_codes.sql',import.meta.url),'utf8'));
 assert.deepEqual(['players','three_v2_players'].map(table=>t.sql.prepare('SELECT * FROM '+table+' ORDER BY id').all()),before);
 const original=t.sql.prepare('SELECT * FROM player_accounts').get();
 assert.equal(original.code,code+'X');assert.equal(original.credential_code,code);assert.equal(original.created_at,99);
 const current=await loginPair(t,'Newer');
 const recovered=await t.request('/api/player-code',{profiles:current.profiles,code:code.toLowerCase()});
 assert.equal(recovered.status,200,JSON.stringify(recovered.data));assert.equal(recovered.data.code,code+'X');
 for(const mode of ['two','three'])assert.equal(recovered.data.profiles[mode].name,'Existing '+mode);
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('custom eleven-character code renames preserve credentials and data, accept any letter case and retire source aliases on merge',async()=>{
 const {renamePlayerCodeSQL}=await import('../operations/rename-player-code.mjs');
 const t=setup(),old=await loginPair(t),current=await loginPair(t,'Newer'),next='customcoder';
 const before=t.sql.prepare('SELECT * FROM player_accounts WHERE code=?').get(old.code);
 const players=t.sql.prepare('SELECT * FROM players ORDER BY id').all();
 const operation=renamePlayerCodeSQL(old.code,next);t.sql.exec(operation);t.sql.exec(operation);
 const after=t.sql.prepare('SELECT * FROM player_accounts WHERE code=?').get(next);
 assert.deepEqual({...after,code:before.code},{...before});
 assert.deepEqual(t.sql.prepare('SELECT * FROM players ORDER BY id').all(),players);
 const refresh=await t.request('/api/achievements',{name:'Older two',score:0,highestTile:2},old.profiles.two);
 assert.equal(refresh.data.playerCode,next);
 assert.ok(!JSON.stringify((await t.request('/api/achievements')).data).includes(next));
 t.sql.prepare('INSERT INTO player_code_aliases VALUES(?,?)').run('LEGACY2345',current.code);
 const recovered=await t.request('/api/player-code',{profiles:current.profiles,code:next.toUpperCase()});
 assert.equal(recovered.status,200);assert.equal(recovered.data.code,next);
 assert.equal((await t.request('/api/player-code',{profiles:old.profiles,code:old.code})).status,200);
 assert.equal((await t.request('/api/player-code',{profiles:old.profiles,code:'legacy2345'})).status,404);
 assert.deepEqual(t.sql.prepare('PRAGMA foreign_key_check').all(),[]);
});

 test('Lab conical achievements authenticate, validate and stay isolated from Classic',async()=>{
  const t=setup(),a=t.player(),b=t.player();await t.submit(a,400,64,'Lab friend');await t.submit(b,800,128,'Other friend');
  const payload={bottles:{'conical-flask':{score:1602,highestTile:256},'conical-flask-water':{score:3200,highestTile:512}}};
  let r=await t.request('/api/lab-achievements',payload,a);assert.equal(r.status,200,JSON.stringify(r.data));
  assert.equal(r.data.bottles['conical-flask'].personal.score,1602);assert.equal(r.data.bottles['conical-flask-water'],undefined);
  assert.equal(t.sql.prepare("SELECT COUNT(*) AS n FROM lab_scores WHERE bottle_id='conical-flask-water'").get().n,0);
  r=await t.request('/api/achievements',undefined);assert.equal(r.data.record.score,800);assert.equal(r.data.bottles['conical-flask'].record,null);
  r=await t.request('/api/lab-achievements',{bottles:{'conical-flask':{score:400,highestTile:64}}},a);assert.equal(r.data.bottles['conical-flask'].personal.score,1602);
  for(const bottles of [{classic:{score:400,highestTile:64}},{'conical-flask':{score:3,highestTile:64}},{'conical-flask':{score:400,highestTile:3}}])assert.equal((await t.request('/api/lab-achievements',{bottles},a)).status,400);
  assert.equal((await t.request('/api/lab-achievements',payload,{...a,token:b.token})).status,403);
  r=await t.request('/api/lab-achievements',undefined);assert.equal(r.status,200);assert.equal(r.data.bottles['conical-flask'].personal,undefined);assert.equal(JSON.stringify(r.data).includes(a.id),false);
 });
 test('player-code recovery merges Lab bests and fences stale identities',async()=>{
  const t=setup();
  const a=await loginPair(t,'Lab older'),b=await loginPair(t,'Lab newer');
  const send=(p,score)=>t.request('/api/lab-achievements',{bottles:{'conical-flask':{score,highestTile:64}}},p.profiles.two);
  await send(a,400);await send(b,800);
  const merged=await t.request('/api/player-code',{profiles:b.profiles,code:a.code});assert.equal(merged.status,200,JSON.stringify(merged.data));
  const r=await send(a,0);assert.equal(r.data.bottles['conical-flask'].personal.score,800);assert.equal(r.data.bottles['conical-flask'].leaderboard.length,1);
  assert.equal((await send(b,1600)).status,409);
 });
