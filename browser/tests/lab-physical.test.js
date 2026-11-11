import test from 'node:test';
import assert from 'node:assert/strict';
import {LabSimulation,LabEngine} from '../dist/lab.js';
import {blob} from '../dist/engine.js';
import {refillRack} from '../dist/rack.js';
import {RackMotion} from '../dist/rack-motion.js';
import {rotorBody} from '../dist/lab-physics.js';

const advance=(s,t)=>{for(let i=0;i<t*120;i++)s.step(1/120);};
const fill=s=>{s.liquid=Array.from({length:180},(_,i)=>{
  const x=76+i%30*7,y=365+Math.floor(i/30)*5.5;
  return {x,y,px:x,py:y};
});};
const setupRack=e=>{e.rack=[{id:100,kind:'rotor',power:2,level:0},{id:101,level:3},{id:102,kind:'rotor',level:0}];e.rackSerial=102;e.selectedId=100;e.incoming={level:1,side:'left'};};

test('stirrers combine by preparing-row drag contact, preserve power through animation and launch',()=>{
  const s=new LabSimulation({seed:42});fill(s);advance(s,1);setupRack(s.engine);
  const motion=new RackMotion();motion.reset(s.engine.rack);
  motion.hold(100,motion.visual.get(102).x,motion.visual.get(102).y);
  assert.equal(s.engine.mergeRackContacts(motion.takeContacts(),[100]),true);
  const combined=s.engine.rack.find(b=>b.kind==='rotor');assert.equal(combined.power,3);
  motion.play(s.engine.rackEvents,s.engine.rack);for(let i=0;i<500;i++)motion.update(1/120);
  const visual=motion.visual.get(combined.id);assert.equal(visual.power,3);
  assert.ok(visual.body.bounds.maxY-visual.body.bounds.minY<16);
  s.engine.select(combined.id);s.fire(0,.2,{x:180,y:58});advance(s,2);
  assert.equal(s.rotors.power,3);assert.equal(s.engine.score,0);assert.equal(s.engine.milestoneCount,0);
});

test('neighboring stirrers combine automatically while acid and ordinary blobs stay distinct',()=>{
  const e=new LabEngine(42);setupRack(e);
  e.rack=[e.rack[0],e.rack[2],{id:101,kind:'acid',level:0}];
  const events=refillRack(e,()=>({level:4,side:'right'}));
  assert.ok(events.some(v=>v.kind==='merge'));assert.equal(e.rack.find(b=>b.kind==='rotor').power,3);
  assert.ok(e.rack.some(b=>b.kind==='acid'));assert.equal(e.milestoneCount,0);
});

test('normal blobs float on acid-created liquid in a bottle without water',()=>{
  const s=new LabSimulation({seed:42,bottleId:'conical-flask'});
  s.liquid=Array.from({length:360},(_,i)=>{const x=75+i%30*7,y=325+Math.floor(i/30)*5.5;return {x,y,px:x,py:y};});
  s.engine.blobs=[blob(1,180,200)];advance(s,8);
  const b=s.solids[0],surface=Math.min(...s.liquid.map(p=>p.y));
  assert.ok(b.bounds.minY<surface);assert.ok(b.bounds.maxY>surface);
  assert.ok(b.y<s.vessel.BOTTLE_FLOOR-35);assert.equal(s.liquid.length,360);
  assert.ok(b.nodes.every(p=>s.vessel.insideBottle(p.x,p.y,.1)));
});

test('physical stirrers exclude blobs and liquid from their occupied capsule',()=>{
  const s=new LabSimulation({seed:42});fill(s);advance(s,1);s.rotors.spawn(s.stirVessel);advance(s,2);
  const r=s.rotors.active;s.rotors.remaining=0;r.angle=0;
  s.engine.blobs=[blob(1,r.x,r.y)];s.liquid=[{x:r.x,y:r.y,px:r.x,py:r.y}];advance(s,1);
  const b=s.solids[0];assert.ok(Math.hypot(b.x-r.x,b.y-r.y)>10);
  const p=s.liquid[0];assert.ok(Math.hypot(p.x-r.x,p.y-r.y)>4);
  const shape=rotorBody(r);assert.ok(shape.bounds.maxX-shape.bounds.minX>3*(shape.bounds.maxY-shape.bounds.minY));
});

test('arrival produces gentle real blob motion, stops, and another arrival restarts it',()=>{
  const moving=new LabSimulation({seed:42,random:()=>.5}),still=new LabSimulation({seed:42,random:()=>.5});
  for(const s of [moving,still]){fill(s);s.engine.blobs=[blob(2,205,230)];advance(s,4);s.rotors.spawn(s.stirVessel,{x:180,y:390});advance(s,.1);}
  still.rotors.remaining=0;advance(moving,2);advance(still,2);
  assert.ok(Math.hypot(moving.solids[0].x-still.solids[0].x,moving.solids[0].y-still.solids[0].y)>2);
  advance(moving,5);assert.equal(moving.rotors.phase,'idle');
  const r=moving.rotors.active,angle=r.angle;advance(moving,3);assert.equal(r.angle,angle);
  moving.rotors.spawn(moving.stirVessel,{x:180,y:390});advance(moving,.5);
  assert.equal(moving.rotors.power,2);assert.equal(moving.rotors.phase,'stirring');assert.notEqual(r.angle,angle);
});
