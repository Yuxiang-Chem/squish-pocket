import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PHYSICS,playerPhysics} from '../dist/physics-settings.js';
import {physicsControlsAllowed,readTestPhysics,writeTestPhysics,resetTestPhysics,TEST_PHYSICS_KEY} from '../dist/test-physics.js';
import {Engine,blob} from '../dist/engine.js';
import {RackMotion,trayRadius} from '../dist/rack-motion.js';
import {prepare,measure} from '../dist/softbody.js';
import {BOTTLES} from '../dist/bottles.js';

test('test physics preferences persist and clamp, while official and unrelated hosts cannot read or write them',()=>{
  const entries=new Map(),storage={getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)},location={hostname:'squish-test.chemisgreat.online'};
  assert.deepEqual(readTestPhysics(storage,location),DEFAULT_PHYSICS);
  assert.equal(writeTestPhysics({stiffness:67,viscosity:35,blobSize:190},storage,location),true);
  assert.deepEqual(readTestPhysics(storage,location),{stiffness:67,viscosity:35,blobSize:190});
  for(const hostname of ['squish.chemisgreat.online','squish-test.chemisgreat.online.attacker.example','chemisgreat.online','']){
    assert.equal(physicsControlsAllowed({hostname}),false);
    assert.deepEqual(readTestPhysics(storage,{hostname}),DEFAULT_PHYSICS);
    assert.equal(writeTestPhysics({blobSize:40},storage,{hostname}),false);
  }
  assert.deepEqual(readTestPhysics(storage,location),{stiffness:67,viscosity:35,blobSize:190});
  writeTestPhysics({stiffness:-10,viscosity:200,blobSize:999},storage,location);
  assert.deepEqual(readTestPhysics(storage,location),{stiffness:0,viscosity:100,blobSize:200});
  entries.set(TEST_PHYSICS_KEY,'{bad');assert.deepEqual(readTestPhysics(storage,location),DEFAULT_PHYSICS);
  const blocked={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
  assert.deepEqual(readTestPhysics(blocked,location),DEFAULT_PHYSICS);assert.equal(writeTestPhysics({},blocked,location),false);
  assert.deepEqual(playerPhysics({stiffness:67,viscosity:35,blobSize:190}),DEFAULT_PHYSICS);
});

test('resizing the live pile and ready row keeps round identity, score and shots in every vessel and mode',()=>{
  for(const mergeMode of ['two','three'])for(const bottleId of Object.keys(BOTTLES)){
    const e=new Engine(7,bottleId,mergeMode);e.score=64;e.shots=3;
    const b=blob(1,180,300);prepare(b,e.radius(b.level),1/120);for(const p of b.nodes)p.bottleSide=true;measure(b,1/120);e.blobs=[b];
    const run=e.milestoneRun,selected=e.selectedId;
    const rack=new RackMotion(true);rack.setBottle(bottleId);rack.reset(e.rack);
    for(const size of [40,200,150]){
      e.setPhysics({stiffness:25,viscosity:45,blobSize:size});rack.setPhysics(e.physics,mergeMode);
      assert.equal(e.score,64);assert.equal(e.shots,3);assert.equal(e.selectedId,selected);assert.equal(e.milestoneRun,run);
      assert.equal(e.blobs[0],b);assert.equal(b.renderRadius,e.radius(b.level));
      for(const node of b.nodes)assert.ok(['x','y','px','py'].every(k=>Number.isFinite(node[k])));
      for(const item of rack.items)assert.equal(item.body.renderRadius,trayRadius(item.level,size*e.rules.blobScale));
    }
    const copy=Engine.restore(JSON.parse(JSON.stringify(e)));assert.equal(copy.score,64);assert.equal(copy.shots,3);assert.equal(copy.milestoneRun,run);
  }
});


test('restart replaces saved overrides with each vessel official defaults, including when storage fails',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},location={hostname:'squish-test.chemisgreat.online'};
 for(const [bottle,size] of [['classic',150],['lab-flask',120],['lab-flask-water',120],['conical-flask',115],['conical-flask-water',115],['separating-funnel',100],['separating-funnel-water',100]]){
  writeTestPhysics({blobSize:40,stiffness:90,viscosity:85},storage,location);
  const reset=resetTestPhysics(bottle,storage,location);assert.deepEqual(reset,{stiffness:10,viscosity:0,blobSize:size});assert.deepEqual(readTestPhysics(storage,location),reset);
 }
 const blocked={setItem(){throw new Error('blocked');}};assert.deepEqual(resetTestPhysics('lab-flask',blocked,location),{stiffness:10,viscosity:0,blobSize:120});
});
