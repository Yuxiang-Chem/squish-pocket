import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Engine} from '../dist/engine.js';
import {loadProfile,captureProgress,roundRecords,Achievements} from '../dist/achievements.js';
import {applyFlaskCorrection,flaskRoundEligible,stampFlaskRound} from '../dist/record-correction.js';
import {profileKeyFor,saveKeyFor} from '../dist/merge-rules.js';

const correctedBoard=score=>({recordEpoch:2,correctionRevision:1,recordPersonal:{score,highestTile:2048},personal:{score,highestTile:2048},record:{name:'Player',score,highestTile:2048},isRecordHolder:true});
function fixture(){
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const profile=loadProfile(storage,'two'),engine=new Engine(7,'lab-flask','two');
  engine.score=20840;engine.highestLevel=10;
  captureProgress(profile,engine);
  return {values,storage,profile,engine};
}
test('correction replaces only the dry personal best and retains the old playable round',()=>{
  const {storage,profile,engine}=fixture();
  profile.bottles['cat-paw-cup']={score:400,highestTile:64};
  profile.recordCelebrations['lab-flask']=20840;
  assert.equal(applyFlaskCorrection(profile,correctedBoard(19420)),true);
  assert.equal(profile.score,20840);assert.equal(profile.highestTile,2048);
  assert.equal(profile.bottles['lab-flask'].score,19420);
  assert.equal(profile.flaskRecord.revision,1);
  assert.deepEqual(profile.bottles['cat-paw-cup'],{score:400,highestTile:64});
  assert.equal(profile.recordCelebrations['lab-flask'],19420);
  assert.equal(flaskRoundEligible(profile,engine),false);
  engine.score=24000;captureProgress(profile,engine);
  assert.equal(profile.score,24000);assert.equal(profile.flaskRecord.score,19420);
  assert.equal(roundRecords(profile,{bottles:{'lab-flask':correctedBoard(19420)}},engine).personalBest,19420);
  storage.setItem(profileKeyFor('two'),JSON.stringify(profile));
  storage.setItem(saveKeyFor('lab-flask','two'),JSON.stringify({version:1,engine}));
  const loaded=loadProfile(storage,'two'),restored=Engine.restore(JSON.parse(JSON.stringify(engine)));
  assert.ok(restored,'Old rounds remain restorable');assert.equal(restored.score,24000);
  assert.equal(loaded.flaskRecord.score,19420);assert.equal(loaded.bottles['lab-flask'].score,19420);
  assert.equal(flaskRoundEligible(loaded,restored),false);
  const fresh=new Engine(8,'lab-flask','two');stampFlaskRound(loaded,fresh);
  fresh.score=20840;fresh.highestLevel=10;captureProgress(loaded,fresh);
  assert.equal(loaded.flaskRecord.score,20840);assert.equal(loaded.flaskRecord.revision,1);
  const saved=Engine.restore(JSON.parse(JSON.stringify(fresh)));
  assert.equal(saved.flaskCorrectionRevision,1);assert.equal(flaskRoundEligible(loaded,saved),true);
  assert.equal(applyFlaskCorrection(loaded,correctedBoard(19420)),false,'Delayed same-revision responses cannot erase fresh points');
  assert.equal(loaded.flaskRecord.score,20840);
});
test('uncorrected players, wet bottles and Three Combine need no revision',()=>{
  const {profile,engine}=fixture();assert.equal(flaskRoundEligible(profile,engine),true);
  applyFlaskCorrection(profile,correctedBoard(19420));
  for(const [id,mode] of [['lab-flask-water','two'],['cat-paw-cup','two'],['lab-flask','three']]){
    const e=new Engine(8,id,mode);assert.equal(flaskRoundEligible(profile,e),true);
  }
});
test('sync adopts the authoritative correction, persists across tabs, and submits fresh revised records',async t=>{
  const {storage,profile,engine}=fixture();
  storage.setItem(profileKeyFor('two'),JSON.stringify(profile));
  for(const [key,value] of Object.entries({localStorage:storage,window:{addEventListener(){}}})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    t.after(()=>{if(original)Object.defineProperty(globalThis,key,original);else delete globalThis[key];});
  }
  const sent=[];let notices=0;
  t.mock.method(globalThis,'fetch',async(path,options)=>{
    sent.push(JSON.parse(options.body));
    return Response.json({mergeMode:'two',bottles:{'lab-flask':correctedBoard(19420)}});
  });
  const active=new Achievements({canCelebrate:()=>false,onRecordCorrection:()=>notices++});
  const other=new Achievements({canCelebrate:()=>false});
  await active.sync(true);assert.equal(sent[0].flaskRecord.score,20840);
  assert.equal(active.profile.flaskRecord.score,19420);assert.equal(notices,1);
  other.persist();assert.equal(other.profile.flaskRecord.score,19420,'An updated tab adopts corrections from local storage');
  other.observe(engine,20840);other.persist();assert.equal(other.profile.bottles['lab-flask'].score,19420);
  const fresh=new Engine(8,'lab-flask','two');stampFlaskRound(active.profile,fresh);
  fresh.score=20840;fresh.highestLevel=10;active.observe(fresh,20840);
  await active.sync(true);
  assert.equal(sent.at(-1).flaskRecord.revision,1);assert.equal(sent.at(-1).flaskRecord.score,20840);
  assert.equal(active.profile.flaskRecord.score,20840);assert.equal(notices,1);
  other.persist();assert.equal(other.profile.flaskRecord.score,20840,'Concurrent same-revision fresh records are preserved');
  assert.equal(new Achievements({canCelebrate:()=>false}).profile.flaskRecord.score,20840);
});
