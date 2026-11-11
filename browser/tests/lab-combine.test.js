import test from 'node:test';
import assert from 'node:assert/strict';
import {LabSimulation,LabEngine,LAB_BOTTLE_IDS} from '../dist/lab.js';
import {Engine} from '../dist/engine.js';
import {refillRack,hasMatchingNeighbors} from '../dist/rack.js';
import {RackMotion} from '../dist/rack-motion.js';
import {BOTTLES} from '../dist/bottles.js';

const advance=(s,seconds)=>{for(let i=0;i<seconds*120;i++)s.step(1/120);};
const supplyAcid=s=>{s.engine.score=3004;let item;do{item=s.engine.newIncoming();}while(item.kind!=='acid');s.engine.incoming={...item,side:'left'};};
const setRack=(s,items)=>{s.engine.rack=items.map((b,i)=>({id:++s.engine.rackSerial,level:0,...b}));s.engine.selectedId=s.engine.rack[1].id;s.engine.syncRack();};

test('Lab supplies acid above 3000 and adds stir bars when there is liquid',()=>{
  const e=new LabEngine(42);
  assert.ok(e.rack.every(b=>!b.kind));assert.equal(e.incoming.kind,undefined);
  for(const score of [0,2999,3000]){
    e.score=score;e.labLiquid=true;
    assert.ok(Array.from({length:1000},()=>e.newIncoming()).every(item=>!item.kind));
  }
  e.score=3001;
  for(const wet of [false,true]){
    e.labLiquid=wet;
    const counts={blob:0,acid:0,rotor:0};
    for(let i=0;i<10000;i++){
      const item=e.newIncoming();counts[item.kind??'blob']++;
      assert.ok(item.level>=0&&item.level<=4);
    }
    assert.ok(counts.acid>350&&counts.acid<650);
    if(wet)assert.ok(counts.rotor>350&&counts.rotor<650);else assert.equal(counts.rotor,0);
  }
  const normal=new Engine(42);for(let i=0;i<1000;i++)assert.equal(normal.newIncoming().kind,undefined);
});

test('special ready items retain their type and never fuse with blobs or acid',()=>{
  const state={rack:[{id:1,level:0,kind:'acid'},{id:2,level:0}],rackSerial:2,selectedId:1,incoming:{kind:'rotor',level:0,side:'right'}};
  const events=refillRack(state,()=>({level:3,side:'left'}));
  assert.equal(events.some(e=>e.kind==='merge'),false);assert.equal(state.rack.length,3);assert.equal(hasMatchingNeighbors(state.rack),false);
  assert.equal(state.rack[2].kind,'rotor');assert.equal(events[0].after[2].kind,'rotor');
});

test('Lab always uses Two Combine in the ready row, including when Three Combine is requested',()=>{
  for(const mode of ['two','three']){
    const e=new LabEngine(42,'conical-flask',mode);
    e.rack=mode==='two'?[{id:100,level:0},{id:101,level:0},{id:102,level:2,kind:'acid'}]:[{id:100,level:0},{id:101,level:0},{id:102,level:0}];
    e.rackSerial=102;e.selectedId=100;e.incoming={level:4,side:'left'};
    const events=refillRack(e,()=>({level:3,side:'left'}));
    assert.equal(e.mergeMode,'two');assert.equal(e.value(0),2);assert.ok(events.some(event=>event.kind==='merge'&&event.level===1&&event.from.length===2));assert.equal(e.rack.length,3);
    assert.equal(e.score,0);
  }
});

test('a random ready acid shot consumes a turn, physically hits a blob and creates liquid',()=>{
  const s=new LabSimulation({seed:42});supplyAcid(s);assert.equal(s.solids.length,0);assert.equal(s.engine.rack.length,3);
  s.engine.select(s.engine.rack[1].id);assert.equal(s.fire(0,.2,{x:180,y:58}),true);advance(s,2);
  assert.equal(s.solids.length,1);const penalty=s.engine.value(s.solids[0].level);const acid=s.engine.rack.find(b=>b.kind==='acid');assert.ok(acid);
  s.engine.select(acid.id);assert.equal(s.fire(0,.2,{x:180,y:58}),true);assert.equal(s.projectiles[0].kind,'acid');
  advance(s,3);assert.equal(s.solids.length,0);assert.equal(s.dissolved,1);assert.ok(s.liquid.length>0);assert.equal(s.engine.shots,2);assert.equal(s.engine.score,3004-penalty);assert.equal(s.engine.labBest,3004);
});

test('stir bars must be launched from the row and later launches strengthen the persistent resident',()=>{
  const s=new LabSimulation({seed:42});advance(s,12);assert.equal(s.rotors.power,0);
  s.addBlob();advance(s,2);s.pour();advance(s,3);
  for(let power=1;power<=2;power++){
    setRack(s,[{level:1},{kind:'rotor'},{kind:'acid'}]);s.engine.cooldown=0;
    assert.equal(s.fire(0,.2,{x:180,y:58}),true);advance(s,2);assert.equal(s.rotors.power,power);assert.equal(s.rotors.active.alpha,1);
  }
  const resident=s.rotors.active;advance(s,12);assert.equal(s.rotors.active,resident);assert.equal(s.rotors.power,2);
});

test('RackMotion keeps chemical type while a new preparing item arrives',()=>{
  const s=new LabSimulation({seed:42}),motion=new RackMotion();supplyAcid(s);motion.setBottle(s.engine.bottleId);motion.reset(s.engine.rack);
  const fired=s.engine.rack[1].id;s.engine.select(fired);s.fire(0,.2,{x:180,y:58});motion.play(s.engine.rackEvents,s.engine.rack,fired);
  for(let i=0;i<300;i++)motion.update(1/120);
  const acid=s.engine.rack.find(b=>b.kind==='acid');assert.ok(acid);assert.equal(motion.visual.get(acid.id).kind,'acid');
  assert.equal(s.engine.moveRack(acid.id,s.engine.rack.find(b=>!b.kind).id),'swap');
});

test('launched stir bars respect the dry conical flask and stay inert until there is liquid',()=>{
  for(const id of LAB_BOTTLE_IDS){
    const s=new LabSimulation({seed:42,bottleId:id});setRack(s,[{level:1},{kind:'rotor'},{level:2}]);
    assert.equal(s.fire(0,.2,{x:180,y:58}),true);advance(s,3);
    assert.equal(s.rotors.power,0);assert.equal(s.projectiles.length,1);
    assert.ok(s.projectiles[0].body.nodes.every(p=>s.vessel.insideBottle(p.x,p.y,.1)));
    assert.equal(s.engine.over,false,id);
  }
  const miss=new LabSimulation({seed:42,bottleId:'conical-flask'});setRack(miss,[{level:1},{kind:'rotor'},{level:2}]);
  miss.fire(0,.7,{x:25,y:58});advance(miss,3);
  assert.equal(miss.rotors.power,0);assert.equal(miss.projectiles.length,0);assert.match(miss.notice,/opening/);
});

test('an acid blob reacts at its first membrane contact, consumes itself and leaves the next blob intact',()=>{
  const s=new LabSimulation({seed:42,bottleId:'conical-flask'});
  const first={level:1,x:180,y:260,vx:0,vy:0,age:0,danger:0,shape:Array(24).fill(0),spring:Array(24).fill(0)},second={...first,level:2,y:340,shape:Array(24).fill(0),spring:Array(24).fill(0)};
  s.engine.blobs=[second,first];setRack(s,[{level:1},{kind:'acid'},{level:2}]);
  assert.equal(s.fire(0,.7,{x:180,y:58}),true);
  for(let i=0;i<60&&!s.reactions.length;i++)s.step(1/120);
  assert.equal(s.reactions.length,1);
  const impact=s.reactions[0];assert.equal(impact.body,first);
  assert.ok(impact.acid.nodes.length>0&&Number.isFinite(impact.contact.x)&&Number.isFinite(impact.contact.y));
  assert.equal(s.liquidVolume,0,'the contact pose is visible before the melt starts');
  advance(s,.1);assert.equal(s.liquidVolume,0);
  assert.equal(s.projectiles.length,0);assert.ok(s.solids.includes(second));assert.ok(!s.solids.includes(first));
  assert.ok(Math.hypot(impact.acid.x-first.x,impact.acid.y-first.y)>first.renderRadius,'reaction begins when outlines meet, before the acid center enters');
  advance(s,2);assert.equal(s.dissolved,1);assert.equal(s.solids.length,1);assert.equal(s.solids[0],second);
});

 test('Lab rejects every non-conical bottle at engine and simulation boundaries',()=>{
  for(const id of Object.keys(BOTTLES).filter(id=>!LAB_BOTTLE_IDS.includes(id))){
    assert.throws(()=>new LabEngine(42,id),/conical/);
    assert.throws(()=>new LabSimulation({bottleId:id}),/conical/);
  }
  assert.equal(new LabEngine(42).bottleId,'conical-flask');
 });
