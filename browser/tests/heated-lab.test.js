import test from 'node:test';
import assert from 'node:assert/strict';
import {HeatedLabSimulation} from '../dist/heated-lab.js';
import {LIQUID_UNIT, membraneArea} from '../dist/lab.js';
import {blob} from '../dist/engine.js';

const dt=1/120;
const fallingVolume=sim=>sim.fallingLiquid.reduce((sum,p)=>sum+p.volume,0);
function advance(sim,ticks){for(let i=0;i<ticks;i++)sim.step(dt);}
function pool(){
  return Array.from({length:280},(_,i)=>{
    const x=90+i%28*6.5,y=325+Math.floor(i/28)*5.5;
    return {x,y,px:x,py:y};
  });
}
function compactedPool(sim,top,spacing){
  const points=[],rowHeight=spacing*Math.sqrt(3)/2,volume=spacing*rowHeight;
  for(let row=0,y=top;y<sim.vessel.BOTTLE_FLOOR-3;row++,y+=rowHeight){
    const left=sim.vessel.bottleLeftAt(y)+6;
    for(let x=left+(row%2)*spacing/2;x<360-left;x+=spacing)points.push({x,y,px:x,py:y,spacing,volume});
  }
  return points;
}

test('a 4 rises from the sloped base in a pool of compacted liquid',()=>{
  const sim=new HeatedLabSimulation({seed:42});
  sim.liquid=compactedPool(sim,318,22);
  const small=blob(1,62,387);
  sim.engine.blobs=[small];
  advance(sim,960);
  assert.equal(sim.engine.over,false);
  assert.ok(small.bounds.maxY<sim.vessel.BOTTLE_FLOOR-25);
});

test('4, 256 and 512 blobs settle without sustained rotation with stirring off',()=>{
  const sim=new HeatedLabSimulation({seed:42});
  sim.liquid=compactedPool(sim,240,16.3);
  const bar=sim.addProjectile('rotor',1,225,402);
  bar.entered=true;bar.body.hasEntered=true;
  const reported=[blob(1,55,391),blob(8,163,331),blob(7,113,283)];
  sim.engine.blobs=[...reported,blob(3,264,268)];
  const heading=b=>Math.atan2(b.nodes[0].y-b.y,b.nodes[0].x-b.x);
  advance(sim,1440);
  const settled=reported.map(heading);
  for(let i=0;i<40;i++){
    advance(sim,12);
    for(const [index,body] of reported.entries()){
      const delta=heading(body)-settled[index];
      assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.25,
        `the ${sim.engine.value(body.level)} should stop rolling after settling`);
    }
  }
  assert.equal(sim.engine.over,false);
  assert.equal(sim.rotors.enabled,false);
  assert.equal(sim.rotors.stirring,false);
  assert.equal(sim.projectiles[0],bar);
});

test('bottom heat halves a blob and dissolves a 2 on the two-second tick',()=>{
  const sim=new HeatedLabSimulation({seed:42,random:()=>.5});
  const large=blob(3,110,350),small=blob(0,250,380);
  sim.engine.blobs=[large,small];sim.engine.score=100;
  advance(sim,360);sim.setHeating(true);advance(sim,239);
  assert.equal(sim.engine.score,100);
  assert.equal(sim.boiling,false);
  const areaBefore=membraneArea(large.nodes)+membraneArea(small.nodes);
  advance(sim,1);
  assert.deepEqual(sim.solids,[large]);assert.equal(large.level,2);
  assert.equal(sim.engine.score,90);assert.equal(sim.engine.labBest,100);
  assert.ok(Math.abs(sim.liquidVolume+fallingVolume(sim)+membraneArea(large.nodes)-areaBefore)<1);
  assert.equal(sim.boiling,true,'heat-created liquid boils on the same step');
  const volume=(sim.liquidVolume+fallingVolume(sim))/LIQUID_UNIT;
  advance(sim,119);assert.equal(sim.fallingLiquid.length,0);
  assert.ok(Math.abs(sim.liquidUnits-volume)<1e-8);assert.equal(sim.steam.length,0);
  advance(sim,1);assert.ok(Math.abs(sim.liquidUnits-(volume-5))<1e-8);
  assert.ok(sim.steam.every(gas=>gas.y<sim.vessel.BOTTLE_MOUTH));assert.ok(sim.steam.length>0);
});

test('existing liquid warms for two seconds before the four-second immersed rule',()=>{
  const sim=new HeatedLabSimulation({seed:42,random:()=>.5});
  sim.liquid=pool();
  const floating=blob(1,180,270);sim.engine.blobs=[floating];sim.engine.score=100;
  advance(sim,360);
  assert.ok(floating.bounds.maxY<sim.vessel.BOTTLE_FLOOR-20);
  sim.setHeating(true);advance(sim,239);assert.equal(sim.boiling,false);
  advance(sim,1);assert.equal(sim.boiling,true);assert.ok(Math.abs(sim.liquidUnits-280)<1e-8);
  advance(sim,479);assert.equal(floating.level,1);assert.equal(sim.engine.score,100);
  advance(sim,1);assert.equal(floating.level,0);assert.equal(sim.engine.score,98);
  sim.setHeating(false);
  const volume=sim.liquidVolume+fallingVolume(sim);advance(sim,600);
  assert.equal(sim.boiling,false);assert.equal(sim.steam.length,0);
  assert.equal(sim.fallingLiquid.length,0);assert.ok(Math.abs(sim.liquidVolume-volume)<1e-8);
});

test('bottom contact takes priority for a blob also in boiling liquid',()=>{
  const sim=new HeatedLabSimulation({seed:42,random:()=>.5});
  sim.liquid=pool().slice(0,30);
  const bottom=blob(4,180,340);sim.engine.blobs=[bottom];sim.engine.score=100;
  advance(sim,360);
  assert.ok(bottom.bounds.maxY>=sim.vessel.BOTTLE_FLOOR-1);
  assert.ok(bottom.nodes.some(p=>p.y>=sim.engine.labFluid.levelAt(p.x)));
  sim.setHeating(true);sim.boiling=true;
  advance(sim,240);
  assert.equal(bottom.level,3);assert.equal(sim.engine.score,84);
});

test('boiling removes 2 to 8 liquid units and stops when the flask is empty',()=>{
  for(const [random,removed] of [[()=>0,2],[()=>.999,8]]){
    const sim=new HeatedLabSimulation({seed:42,random});
    sim.liquid=pool().slice(0,8);
    sim.setHeating(true);advance(sim,360);
    assert.ok(Math.abs(sim.liquidUnits-(8-removed))<1e-8);
    advance(sim,480);
    assert.equal(sim.liquidVolume,0);assert.equal(sim.boiling,false);
  }
});

test('unpowered bars fall freely, yield to blobs and combine when Open stir is on',()=>{
  const sim=new HeatedLabSimulation({seed:42,random:()=>.5});
  const fireBar=x=>{
    sim.engine.rack.find(item=>item.id===sim.engine.selectedId).kind='rotor';
    assert.equal(sim.fire(0,.2,{x,y:58}),true);
  };
  fireBar(137);advance(sim,240);
  fireBar(220);advance(sim,240);
  assert.equal(sim.projectiles.length,2);
  assert.ok(sim.projectiles.every(bar=>bar.entered&&bar.y>sim.vessel.BOTTLE_FLOOR-8));
  assert.equal(sim.rotors.power,0);assert.equal(sim.rotors.merges,0);
  const bar=sim.projectiles[0],x=bar.x;
  sim.engine.blobs=[blob(1,x-15,bar.y-65,150,230)];advance(sim,50);
  assert.ok(Math.abs(bar.x-x)>3,'a blob can shove a free bar at the bottom');
  sim.engine.blobs=[];

  sim.setStirring(true);advance(sim,8);
  assert.ok(sim.rotors.incoming);assert.equal(sim.projectiles.length,1);
  sim.setStirring(false);advance(sim,60);
  assert.equal(sim.rotors.incoming,null);assert.equal(sim.projectiles.length,2);
  assert.equal(sim.rotors.merges,0);assert.equal(sim.rotors.stirring,false);
  sim.setStirring(true);advance(sim,380);
  assert.equal(sim.projectiles.length,0);assert.equal(sim.rotors.incoming,null);
  assert.equal(sim.rotors.power,2);assert.equal(sim.rotors.merges,1);
  assert.equal(sim.rotors.stirring,true);
  assert.equal(sim.rotors.active.x,180);
  assert.ok(sim.rotors.active.y>sim.vessel.BOTTLE_FLOOR-22);
  sim.setStirring(false);advance(sim,60);
  assert.equal(sim.projectiles[0].power,2,'the combined bar keeps its power when released');
  assert.equal(sim.rotors.stirring,false);
  sim.setHeating(true);sim.reset();
  assert.equal(sim.heating,false);assert.equal(sim.rotors.enabled,false);assert.equal(sim.rotors.power,0);
  assert.equal(sim.projectiles.length,0);assert.equal(sim.engine.heatedLab,true);
});

test('a seated stir bar draws floating matches together while the switch is on',()=>{
  for(const enabled of [false,true]){
    const sim=new HeatedLabSimulation({seed:42,random:()=>.5});
    sim.liquid=pool();
    sim.engine.blobs=[blob(1,115,270),blob(1,245,275)];
    sim.setStirring(true);sim.rotors.spawn(sim.stirVessel,{x:180,y:385});
    advance(sim,40);sim.setStirring(false);advance(sim,460);sim.setStirring(enabled);advance(sim,600);
    assert.equal(sim.solids.length,enabled?1:2);
    assert.equal(sim.engine.score,enabled?8:0);
    assert.ok(Math.abs(sim.liquidUnits-280)<1e-8,'circulation preserves liquid');
  }
});

test('a blob dissolving at the mouth drains downward before its volume joins the pool',()=>{
  const sim=new HeatedLabSimulation({seed:42});
  sim.liquid=pool();
  const mouth=sim.vessel.BOTTLE_MOUTH;
  const target=blob(3,180,mouth+2);
  sim.engine.blobs=[target];
  sim.engine.rack.find(item=>item.id===sim.engine.selectedId).kind='acid';
  assert.equal(sim.fire(0,.7,{x:180,y:58}),true);
  for(let i=0;i<30&&!sim.reactions.length;i++)advance(sim,1);
  assert.equal(sim.reactions[0]?.body,target);
  assert.ok(target.bounds.minY<mouth);
  const originalVolume=sim.liquidVolume,melted=sim.reactions[0].volume;
  advance(sim,60);
  assert.ok(sim.fallingLiquid.length>0);
  assert.equal(sim.liquidVolume,originalVolume,'melt at the neck is still falling');
  const drop=sim.fallingLiquid[0],y=drop.y;
  advance(sim,1);assert.ok(drop.y>y);
  assert.equal(sim.engine.over,false);
  advance(sim,360);
  assert.equal(sim.dissolved,1);assert.equal(sim.fallingLiquid.length,0);
  assert.ok(Math.abs(sim.liquidVolume-originalVolume-melted)<1e-7);
  assert.equal(sim.engine.over,false);assert.equal(sim.liquidSpill,null);
});

test('only a pool that fills the flask to the rim triggers the liquid game over',()=>{
  const sim=new HeatedLabSimulation({seed:42});
  const {BOTTLE_MOUTH:mouth,BOTTLE_FLOOR:floor}=sim.vessel;
  sim.liquid=[{x:180,y:mouth+.5,px:180,py:mouth+3}];
  advance(sim,24);
  assert.equal(sim.engine.over,false);assert.equal(sim.liquidSpill,null);

  sim.liquid=[];
  const spacing=15,volume=spacing**2*Math.sqrt(3)/2;
  for(let y=mouth+8;y<floor;y+=spacing){
    const left=sim.vessel.bottleLeftAt(y)+9;
    for(let x=left;x<360-left;x+=spacing)sim.liquid.push({x,y,px:x,py:y,spacing,volume});
  }
  advance(sim,1);assert.equal(sim.engine.over,false,'the pool must remain near the rim briefly');
  advance(sim,30);
  assert.equal(sim.engine.over,true);assert.equal(sim.engine.endReason,'liquid-spill');
  assert.equal(sim.liquidSpill.y,mouth);
  const poolAtSpill=sim.liquidVolume;sim.animateLiquidSpill(.35);
  assert.equal(sim.liquidVolume,poolAtSpill);
});

test('free and powered bars divert droplets and can both be displaced by blobs',()=>{
  for(const powered of [false,true]){
    const sim=new HeatedLabSimulation({seed:42,random:()=>.5});
    if(powered){
      sim.setStirring(true);sim.rotors.spawn(sim.stirVessel,{x:180,y:390});advance(sim,25);
    }else{
      const free=sim.addProjectile('rotor',1,180,385);
      free.entered=true;free.body.hasEntered=true;
      advance(sim,150);
    }
    const bar=sim.rotors.active??sim.projectiles[0];
    sim.addLiquidPoint({x:180,y:133,px:180,py:133,spacing:5.5,volume:25});
    advance(sim,160);
    assert.equal(sim.fallingLiquid.length,0);
    assert.ok(Math.abs(sim.liquid[0].x-180)>5,'liquid lands beside the capsule');
    assert.ok(sim.liquid[0].y<sim.vessel.BOTTLE_FLOOR);
    assert.equal(sim.liquidVolume,25);
    const x=bar.x,y=bar.y;
    sim.engine.blobs=[blob(1,x-15,y-65,150,230)];
    let displacement=0;
    for(let i=0;i<50;i++){
      advance(sim,1);displacement=Math.max(displacement,Math.hypot(bar.x-x,bar.y-y));
    }
    assert.ok(displacement>3,'the bar yields to the blob instead of acting as a wall');
    assert.equal(sim.engine.over,false);
  }
});
