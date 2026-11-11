import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BOTTLES,bottleFor,isBottleId} from '../dist/bottles.js';
import {Engine,blob} from '../dist/engine.js';
import {prepare,measure} from '../dist/softbody.js';
import {translate} from '../dist/i18n.js';

const g=BOTTLES['cat-paw-cup'],dt=1/120;
test('each registered bottle has a selectable card and an achievement tab',()=>{
  const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  for(const id of Object.keys(BOTTLES)){
    assert.ok(html.includes(`data-bottle="${id}"`));
    assert.ok(html.includes(`id="achievement-tab-${id}"`));
  }
});
test('the inner paw chamber has a broad mouth, four toe lobes and solid notches',()=>{
  assert.ok(isBottleId(g.id));assert.equal(bottleFor(g.id),g);assert.equal(g.mouths.length,1);
  assert.equal(g.BOTTLE_MOUTH,111);assert.equal(g.mouths[0].maxX-g.mouths[0].minX,246);
  for(const x of [77,283])assert.ok(g.contains(x,304));
  for(const x of [132,228])assert.ok(g.contains(x,380));
  assert.equal(g.contains(180,385),false,'the central toe notch is glass');
  for(const x of [95,265])assert.equal(g.contains(x,350),false);
  assert.equal(g.contains(45,220),false,'the gap between the two glass walls is not playable');
  for(let y=115;y<395;y+=5)for(let x=20;x<=340;x+=5)assert.equal(g.contains(x,y),g.contains(360-x,y));
  assert.equal(translate(g.name,'zh-CN'),'猫爪杯');
  assert.equal(translate('Start game · Cat paw cup','zh-CN'),'开始游戏 · 猫爪杯');
});

test('all ready-row positions enter the paw cup and survive save restoration in both combine modes',()=>{
  for(const mode of ['two','three'])for(const x of [114,180,246]){
    const e=new Engine(42,g.id,mode);
    e.rack=[{id:1,level:0},{id:2,level:2},{id:3,level:4}];e.selectedId=1;e.syncRack();
    assert.ok(e.shoot(0,.25,true,{x,y:60}));
    for(let i=0;i<480;i++){
      e.step(dt);assert.equal(e.over,false);
      for(const b of e.blobs)for(const p of b.nodes){
        assert.ok([p.x,p.y,p.px,p.py].every(Number.isFinite));
        if(p.bottleSide)assert.ok(g.contains(p.x,p.y,.001));
      }
    }
    assert.ok(e.blobs[0].inBottle);assert.ok(e.blobs[0].y>290);
    const restored=Engine.restore(JSON.parse(JSON.stringify(e)));
    assert.equal(restored.bottleId,g.id);assert.equal(restored.shots,1);assert.equal(restored.score,e.score);
    restored.step(dt);assert.equal(restored.over,false);
  }
});

test('paw floor collision keeps full membrane chords out of the toe notches',()=>{
  const e=new Engine(42,g.id),b=blob(8,180,325);prepare(b,e.radius(8),dt);
  b.hasEntered=true;b.inBottle=true;b.nodes.forEach(p=>p.bottleSide=true);
  for(let i=0;i<8;i++)g.bottleWalls(b);
  measure(b,dt);
  for(let i=0;i<b.nodes.length;i++){
    const a=b.nodes[i],next=b.nodes[(i+1)%b.nodes.length];
    for(let k=0;k<=20;k++)assert.ok(g.contains(a.x+(next.x-a.x)*k/20,a.y+(next.y-a.y)*k/20,.1));
  }
});
