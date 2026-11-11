import test from 'node:test';
import assert from 'node:assert/strict';
import {LabRotors,MAX_ROTOR_POWER} from '../dist/lab-rotors.js';
import {LabSimulation} from '../dist/lab.js';
import {BOTTLES} from '../dist/bottles.js';

const wet=BOTTLES['conical-flask-water'],dry=BOTTLES['conical-flask'];
const advance=(system,seconds,vessel=wet)=>{for(let i=0;i<Math.round(seconds*120);i++)system.advance(1/120,vessel);};
const advanceLab=(sim,seconds)=>{for(let i=0;i<Math.round(seconds*120);i++)sim.step(1/120);};
const centered=()=>{const s=new LabRotors(()=>.5);s.spawn(wet);advance(s,1.5);return s;};

test('rotors enter through the opening only when supplied and move to the center in water',()=>{
  const early=new LabRotors(()=>0),late=new LabRotors(()=>.99);
  advance(early,6,dry);assert.equal(early.items.length,0);assert.equal(early.spawn(dry),false);
  advance(early,10);assert.equal(early.items.length,0);assert.equal(early.spawn(wet),true);
  advance(early,.1);advance(late,2.6);
  assert.equal(early.phase,'entering');assert.equal(late.items.length,0);
  assert.ok(early.incoming.y<wet.water.level);assert.equal(early.active,null);
  advance(early,1.5);assert.equal(early.phase,'stirring');assert.equal(early.power,1);
  assert.deepEqual({x:early.active.x,y:early.active.y},early.center(wet));
  assert.equal(late.spawn(wet,{x:180,y:300}),true);advance(late,1);assert.equal(late.power,1);
});

test('the resident stays visible but stops rotating and stirring after a gentle burst',()=>{
  const s=centered(),resident=s.active,angle=resident.angle;s.nextSpawn=100;
  advance(s,20);
  assert.equal(s.active,resident);assert.equal(s.items.length,1);assert.equal(s.items[0],resident);
  assert.equal(resident.alpha,1);assert.equal(s.phase,'idle');assert.equal(s.power,1);
  const stopped=resident.angle;advance(s,3);assert.equal(resident.angle,stopped);
  assert.notEqual(resident.angle,angle);assert.deepEqual(s.currentAt(210,332,wet.water),{vx:0,vy:0});
  s.spawn(wet);advance(s,1.5);assert.equal(s.phase,'stirring');assert.ok(s.currentAt(210,332,wet.water).vy>0);
});

test('new arrivals combine with the visible resident automatically and increase its strength',()=>{
  const s=centered(),resident=s.active,id=resident.id;
  for(let power=2;power<=5;power++){
    assert.equal(s.spawn(wet),true);assert.equal(s.items.length,2);
    assert.equal(s.active,resident);assert.ok(s.items.includes(resident));assert.equal(resident.alpha,1);
    assert.ok(s.currentAt(210,332,wet.water).vy>0);
    const before=Math.hypot(...Object.values(s.currentAt(210,332,wet.water)));
    advance(s,1.5);
    assert.equal(s.active,resident);assert.equal(resident.id,id);assert.equal(s.incoming,null);
    assert.equal(s.items.length,1);assert.equal(s.power,power);assert.equal(s.merges,power-1);
    assert.ok(Math.hypot(...Object.values(s.currentAt(210,332,wet.water)))>before);
  }
});

test('successive supplied arrivals join while the resident stirs, without a missing-rotor frame',()=>{
  const s=new LabRotors(()=>0);let resident=null,sawArrivalWithResident=false;
  for(let i=0;i<2400;i++){
    if(i%360===0)s.spawn(wet);
    s.advance(1/120,wet);
    if(s.active&&!resident)resident=s.active;
    if(!resident)continue;
    assert.equal(s.active,resident);assert.ok(s.items.includes(resident));assert.equal(resident.alpha,1);
    assert.notEqual(s.phase,'waiting');assert.ok(wet.contains(resident.x,resident.y));
    if(s.incoming){sawArrivalWithResident=true;assert.equal(s.items.length,2);assert.ok(wet.contains(s.incoming.x,s.incoming.y));}
  }
  assert.ok(sawArrivalWithResident);assert.ok(s.merges>=3);assert.equal(s.power,s.merges+1);
});

test('only one arrival enters at a time, power stays bounded and invalid steps change nothing',()=>{
  const s=centered();
  for(let i=0;i<MAX_ROTOR_POWER+2;i++){
    assert.equal(s.spawn(wet),true);assert.equal(s.spawn(wet),false);advance(s,1.5);
  }
  assert.equal(s.power,MAX_ROTOR_POWER);assert.equal(s.active.alpha,1);assert.equal(s.items.length,1);
  const before=JSON.stringify(s);
  for(const dt of [0,-1,NaN,Infinity,1])s.advance(dt,wet);
  assert.equal(JSON.stringify(s),before);
});

test('gentle burst currents affect submerged compound while stronger residents produce stronger flow',()=>{
  const s=centered(),first=s.currentAt(210,332,wet.water);assert.ok(first.vy>10);
  s.spawn(wet);advance(s,1.5);const stronger=s.currentAt(210,332,wet.water);assert.ok(stronger.vy>first.vy);
  assert.deepEqual(s.currentAt(210,250,wet.water),{vx:0,vy:0});assert.deepEqual(s.currentAt(210,332,null),{vx:0,vy:0});
  const point={x:210,y:332,px:210,py:332};s.stir([point],1/120,wet.water);
  assert.ok(Math.hypot(point.x-point.px,point.y-point.py)>0);
});

test('persistent rotors circulate acid-created liquid in bursts and clear on reset',()=>{
  const sim=new LabSimulation({random:()=>.5,seed:73});sim.engine.setPhysics({blobSize:150});sim.addBlob();advanceLab(sim,2);
  assert.equal(sim.pour(),true);advanceLab(sim,2);
  assert.equal(sim.dissolved,1);const count=sim.liquid.length;assert.ok(count>100);
  assert.equal(sim.rotors.power,0);const positions=sim.liquid.map(p=>({x:p.x,y:p.y}));
  sim.rotors.spawn(sim.stirVessel);advanceLab(sim,2);sim.rotors.spawn(sim.stirVessel);advanceLab(sim,6);
  assert.ok(sim.rotors.power>=2);assert.equal(sim.rotors.active.alpha,1);assert.equal(sim.liquid.length,count);
  assert.ok(sim.liquid.some((p,i)=>Math.hypot(p.x-positions[i].x,p.y-positions[i].y)>20));
  assert.ok(sim.liquid.every(p=>sim.vessel.contains(p.x,p.y)&&['x','y','px','py'].every(k=>Number.isFinite(p[k]))));
  const seed=sim.engine.seed,resident=sim.rotors.active;advanceLab(sim,6);
  assert.equal(sim.rotors.active,resident);assert.equal(sim.liquid.length,count);assert.equal(sim.engine.seed,seed);
  sim.reset();assert.equal(sim.stirVessel,null);assert.equal(sim.rotors.items.length,0);assert.equal(sim.rotors.power,0);assert.equal(sim.liquid.length,0);
});
