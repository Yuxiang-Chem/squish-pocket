import test from 'node:test';
import assert from 'node:assert/strict';
import {LabSimulation} from '../dist/lab.js';

const advance=(sim,seconds)=>{for(let i=0;i<Math.round(seconds*120);i++)sim.step(1/120);};
const settled=()=>{const sim=new LabSimulation({seed:73,bottleId:'conical-flask'});sim.engine.setPhysics({blobSize:150});sim.addBlob();advance(sim,2);return sim;};

test('lab starts with an independent jelly specimen and acid needs physical contact',()=>{
  const sim=settled(),before=sim.solids[0];
  assert.equal(sim.engine.score,0);assert.equal(sim.liquid.length,0);
  assert.equal(sim.pour(),true);assert.equal(sim.pour(),false);
  assert.equal(sim.solids[0],before);assert.equal(sim.reactions.length,0);
  advance(sim,.05);assert.equal(sim.reactions.length,0);
  advance(sim,.7);assert.equal(sim.solids.length,0);assert.equal(sim.reactions.length,1);
  assert.ok(sim.liquid.length>0);assert.equal(sim.pour(),false);
});

test('strong acid turns a whole blob into contained, spreading liquid without points',()=>{
  const sim=settled(),width=sim.solids[0].bounds.maxX-sim.solids[0].bounds.minX;
  sim.pour();advance(sim,.5);const volume=sim.reactions[0].volume;
  advance(sim,6);
  assert.equal(sim.dissolved,1);assert.equal(sim.solids.length,0);assert.equal(sim.reactions.length,0);
  assert.ok(Math.abs(sim.liquidVolume-volume)<1e-8);assert.equal(sim.engine.score,0);assert.equal(sim.engine.shots,0);
  assert.ok(Math.max(...sim.liquid.map(p=>p.x))-Math.min(...sim.liquid.map(p=>p.x))>width*2);
  assert.ok(Math.max(...sim.liquid.map(p=>p.y))-Math.min(...sim.liquid.map(p=>p.y))<25);
  assert.ok(sim.liquid.every(p=>sim.vessel.contains(p.x,p.y)&&['x','y','px','py'].every(k=>Number.isFinite(p[k]))));
});

test('stirring moves liquid, preserves its amount and keeps it inside glass',()=>{
  const sim=settled();sim.pour();advance(sim,4);
  const positions=sim.liquid.map(p=>({x:p.x,y:p.y})),count=sim.liquid.length;
  sim.stir();advance(sim,.1);
  assert.ok(sim.liquid.some((p,i)=>Math.hypot(p.x-positions[i].x,p.y-positions[i].y)>1));
  advance(sim,4);assert.equal(sim.liquid.length,count);assert.ok(sim.liquid.every(p=>sim.vessel.contains(p.x,p.y)));
});

test('new specimens dissolve into the existing pool until the bounded bench is full',()=>{
  const sim=settled();let count=0,volume=0;
  while(count<8){
    assert.equal(sim.pour(),true);advance(sim,4);count++;
    assert.equal(sim.dissolved,count);assert.ok(sim.liquidVolume>volume);volume=sim.liquidVolume;
    if(!sim.addBlob())break;
    advance(sim,2);
  }
  assert.ok(count>=4);assert.ok(count<8);assert.ok(sim.liquid.length<=720);
  assert.equal(sim.canAdd,false);assert.equal(sim.pour(),false);
  assert.ok(sim.liquid.every(p=>sim.vessel.contains(p.x,p.y)));
});

test('aiming at empty glass wastes no acid and reset restores a clean experiment',()=>{
  const sim=settled();assert.equal(sim.pour(20),false);assert.equal(sim.drops.length,0);
  assert.equal(sim.pour(sim.solids[0].x),true);advance(sim,3);
  sim.reset();assert.equal(sim.solids.length,0);assert.equal(sim.engine.rack.length,3);assert.equal(sim.liquid.length,0);assert.equal(sim.dissolved,0);
  assert.equal(sim.reactions.length,0);assert.equal(sim.drops.length,0);assert.equal(sim.bubbles.length,0);
});

test('invalid timesteps do not advance the lab',()=>{
  const sim=settled(),before=JSON.stringify(sim);
  for(const dt of [0,-1,NaN,Infinity,1])sim.step(dt);
  assert.equal(JSON.stringify(sim),before);
});
