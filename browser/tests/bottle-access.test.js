import test from 'node:test';
import assert from 'node:assert/strict';
import {canChooseBottle,nextBottleUnlock,testBottlesUnlocked,BOTTLE_UNLOCK_ORDER as order} from '../dist/bottle-access.js';
import {Engine} from '../dist/engine.js';
import {captureProgress,loadProfile} from '../dist/achievements.js';
import {ruleFor,profileKeyFor,saveKeyFor} from '../dist/merge-rules.js';

const available=(profile,mode)=>order.filter(id=>canChooseBottle(id,profile,mode));

test('the test site unlocks every valid bottle for either rule without creating milestone records',()=>{
  const location={hostname:'squish-test.chemisgreat.online'};
  for(const mode of ['two','three']){
    const profile={mergeMode:mode,bottles:{}},before=JSON.stringify(profile);
    assert.equal(testBottlesUnlocked(location),true);
    for(const id of order)assert.equal(canChooseBottle(id,profile,mode,location),true);
    assert.equal(canChooseBottle('unknown',profile,mode,location),false);
    assert.equal(nextBottleUnlock(profile,mode,location),null);
    assert.equal(JSON.stringify(profile),before);
  }
});

test('official and other hosts retain their existing independent bottle progression',()=>{
  for(const hostname of ['squish.chemisgreat.online','localhost','127.0.0.1','squish-test.chemisgreat.online.example.com','']){
    const location={hostname};assert.equal(testBottlesUnlocked(location),false);
    for(const mode of ['two','three']){
      const profile={mergeMode:mode,bottles:{}};
      assert.deepEqual(order.filter(id=>canChooseBottle(id,profile,mode,location)),['classic']);
      assert.deepEqual(nextBottleUnlock(profile,mode,location),{from:'classic',to:'classic-water',value:ruleFor(mode).milestone});
      profile.bottles.classic={highestTile:ruleFor(mode).milestone};
      assert.deepEqual(order.filter(id=>canChooseBottle(id,profile,mode,location)),['classic','classic-water']);
    }
  }
});

test('Cat paw cup follows the existing progression without relocking bottles',()=>{
  assert.deepEqual(order,['classic','classic-water','separating-funnel','conical-flask','separating-funnel-water','conical-flask-water','lab-flask','lab-flask-water','cat-paw-cup']);
});

test('scores, public/overall peaks and out-of-order records cannot skip the first bottle',()=>{
  for(const profile of [undefined,{}, {score:100000,highestTile:4096},
    {bottles:{classic:{score:100000,highestTile:1024}}},
    {bottles:{'lab-flask':{highestTile:4096},'classic-water':{highestTile:2048}}},
    {bottles:{classic:{highestTile:2049}}}]){
    assert.deepEqual(available(profile,'two'),['classic']);
  }
  assert.equal(canChooseBottle('unknown',{}),false);
});

test('each bottle milestone unlocks exactly one successor in displayed order',()=>{
  for(const mode of ['two','three']){
    const rule=ruleFor(mode),profile={mergeMode:mode,bottles:{}};
    for(let i=0;i<order.length-1;i++){
      assert.deepEqual(available(profile,mode),order.slice(0,i+1));
      assert.deepEqual(nextBottleUnlock(profile,mode),{from:order[i],to:order[i+1],value:rule.milestone});
      profile.bottles[order[i]]={highestTile:rule.milestone/rule.base};
      assert.equal(canChooseBottle(order[i+1],profile,mode),false);
      profile.bottles[order[i]].highestTile=rule.milestone;
      assert.deepEqual(available(profile,mode),order.slice(0,i+2));
    }
    assert.equal(nextBottleUnlock(profile,mode),null);
  }
  const profile={bottles:{classic:{highestTile:4096}}};
  assert.deepEqual(available(profile,'two'),['classic','classic-water']);
});

test('Two and Three Combine progression remain independent and validate their own tile values',()=>{
  for(const mode of ['two','three']){
    const other=mode==='two'?'three':'two',value=ruleFor(mode).milestone;
    const profile={mergeMode:mode,bottles:Object.fromEntries(order.map(id=>[id,{highestTile:value}]))};
    assert.deepEqual(available(profile,mode),order);
    assert.deepEqual(available(profile,other),['classic']);
    profile.bottles.classic.highestTile=ruleFor(other).milestone;
    assert.deepEqual(available(profile,mode),['classic']);
  }
});

test('real merges in every newly opened bottle advance one step and survive restart/reload',()=>{
  for(const mode of ['two','three']){
    const profile=loadProfile({getItem:()=>null},mode),level=mode==='three'?6:9;
    for(let i=0;i<order.length-1;i++){
      const engine=new Engine(123,order[i],mode);
      engine.rack=[{id:1,level},{id:2,level},{id:3,level:mode==='three'?level:0}];engine.rackSerial=3;
      captureProgress(profile,engine);
      assert.deepEqual(available(profile,mode),order.slice(0,i+1));
      engine.moveRack(1,2);captureProgress(profile,engine);
      assert.equal(profile.bottles[order[i]].highestTile,ruleFor(mode).milestone);
      assert.deepEqual(available(profile,mode),order.slice(0,i+2));
    }
    captureProgress(profile,new Engine(456,'classic',mode));
    const reloaded=loadProfile({getItem:key=>key===profileKeyFor(mode)?JSON.stringify(profile):null},mode);
    assert.deepEqual(available(reloaded,mode),order);
  }
});

test('saved rounds recover every completed step while later saves cannot skip a missing earlier step',()=>{
  for(const mode of ['two','three']){
    const saves=new Map();
    for(const id of order.slice(0,-1)){
      const engine=new Engine(123,id,mode);engine.highestLevel=mode==='three'?7:10;
      saves.set(saveKeyFor(id,mode),JSON.stringify({version:1,engine,best:50000}));
    }
    const recovered=loadProfile({getItem:key=>saves.get(key)??null},mode);
    assert.deepEqual(available(recovered,mode),order);
    saves.delete(saveKeyFor('classic',mode));
    const missing=loadProfile({getItem:key=>saves.get(key)??null},mode);
    assert.deepEqual(available(missing,mode),['classic']);
    assert.deepEqual(nextBottleUnlock(missing,mode),{from:order[0],to:order[1],value:ruleFor(mode).milestone});
  }
});

test('official Cat paw cup is last and requires the milestone in every one of the eight earlier bottles',()=>{
 const official={hostname:'squish.chemisgreat.online'};
 assert.equal(order.at(-1),'cat-paw-cup');assert.equal(order.length,9);
 for(const mode of ['two','three']){
  const milestone=ruleFor(mode).milestone,profile={mergeMode:mode,bottles:Object.fromEntries(order.map(id=>[id,{score:milestone*10,highestTile:milestone}]))};
  assert.equal(canChooseBottle('cat-paw-cup',profile,mode,official),true);
  for(const id of order.slice(0,-1)){
   delete profile.bottles[id];
   assert.equal(canChooseBottle('cat-paw-cup',profile,mode,official),false,id+' must be completed');
   profile.bottles[id]={score:milestone*10,highestTile:milestone/ruleFor(mode).base};
   assert.equal(canChooseBottle('cat-paw-cup',profile,mode,official),false,id+' needs its full milestone');
   profile.bottles[id].highestTile=milestone;
  }
 }
});
