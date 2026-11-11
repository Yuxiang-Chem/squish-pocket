import test from 'node:test';
import assert from 'node:assert/strict';
import {LabSimulation,MAX_LIQUID_PARTICLES} from '../dist/lab.js';
import {Engine,blob} from '../dist/engine.js';
import {recordEligible,recordScore} from '../dist/record-epoch.js';
import {captureProgress,roundRecords} from '../dist/achievements.js';

const advance=(s,seconds)=>{for(let i=0;i<seconds*120;i++)s.step(1/120);};
const particles=()=>Array.from({length:60},(_,i)=>{const x=155+i%10*5.5,y=330+Math.floor(i/10)*5.5;return {x,y,px:x,py:y};});
test('Lab ignores Three Combine requests and scores ordinary two-blob merges',()=>{
  const s=new LabSimulation({seed:42,mergeMode:'three'});
  assert.equal(s.engine.mergeMode,'two');assert.equal(s.engine.value(0),2);
  s.engine.blobs=[blob(0,165,340),blob(0,198,340)];advance(s,2);
  assert.equal(s.engine.score,4);assert.equal(s.engine.blobs.length,1);assert.equal(s.engine.value(s.engine.blobs[0].level),4);
});

test('different blob sizes contribute their full membrane area after repeated acid hits',()=>{
  const sim=new LabSimulation({seed:42});
  let expected=0,small;
  for(const level of [1,6,6,6,6]){
    const target=blob(level,180,295);
    sim.engine.blobs=[target];sim.step(1/120);
    const nodes=target.nodes;
    const area=Math.abs(nodes.reduce((sum,p,i)=>{
      const q=nodes[(i+1)%nodes.length];return sum+p.x*q.y-q.x*p.y;
    },0))/2;
    if(level===1)small=area;else assert.ok(area>small*2);
    sim.dissolve(target,{x:target.x,y:target.bounds.minY});
    expected+=area;
    advance(sim,2);
    assert.ok(Math.abs(sim.liquidVolume-expected)<1e-7);
    assert.ok(sim.liquid.length<=MAX_LIQUID_PARTICLES);
    assert.ok(sim.liquid.every(p=>sim.vessel.contains(p.x,p.y)));
  }
});

test('a dry-bottle stir bar activates when acid creates liquid, and further bars can be supplied',()=>{
  const s=new LabSimulation({seed:42,bottleId:'conical-flask'});
  function ready(kind){s.engine.rack=[{id:++s.engine.rackSerial,level:1},{id:++s.engine.rackSerial,level:0,kind},{id:++s.engine.rackSerial,level:3}];s.engine.selectedId=s.engine.rack[1].id;s.engine.cooldown=0;s.engine.syncRack();}
  ready('rotor');s.fire(0,.2,{x:180,y:58});advance(s,2);assert.equal(s.rotors.power,0);
  s.addBlob();advance(s,2);ready('acid');s.fire(0,.6,{x:s.solids[0].x,y:58});advance(s,4);
 assert.ok(s.liquid.length>0);assert.equal(s.rotors.power,1);assert.ok(s.engine.labLiquid);
  s.engine.score=3001;let bars=0;for(let i=0;i<1000;i++)if(s.engine.newIncoming().kind==='rotor')bars++;assert.ok(bars>20&&bars<80);
  ready('rotor');s.fire(0,.2,{x:180,y:58});advance(s,3);assert.equal(s.rotors.power,2);
});

test('any remaining liquid sustains stirring, and an empty reset removes it',()=>{
  const s=new LabSimulation({seed:42});s.liquid=particles();s.rotors.spawn(s.stirVessel);advance(s,2);
  const resident=s.rotors.active;advance(s,3);
  assert.equal(s.rotors.active,resident);assert.equal(s.rotors.power,1);assert.equal(s.liquid.length,60);
  assert.ok(s.stirVessel);s.reset({bottleId:'conical-flask'});advance(s,8);
  assert.equal(s.stirVessel,null);assert.equal(s.rotors.power,0);assert.equal(s.projectiles.length,0);
});

test('Lab score and milestones never enter normal records or personal bests',()=>{
  const s=new LabSimulation({seed:42}),e=s.engine;
  e.score=9000;e.highestLevel=11;e.milestoneCount=99;e.labBest=8000;
  const profile={mergeMode:'two',score:24,highestTile:4,bottles:{classic:{score:24,highestTile:4}},milestoneRuns:{}};
  const before=JSON.stringify(profile);assert.equal(recordEligible(e),false);assert.equal(recordScore(e),0);
  assert.equal(captureProgress(profile,e,9000),false);assert.equal(JSON.stringify(profile),before);
  assert.deepEqual(roundRecords(profile,{},e),{personalBest:9000,worldBest:null});
  const normal=new Engine(42);normal.score=8;assert.equal(recordEligible(normal),true);assert.equal(recordScore(normal),8);
});
