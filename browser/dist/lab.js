import {liquidMedium,collideRotors} from './lab-physics.js?v=122';
import {rotorRadius} from './lab-rotors.js?v=122';
import {Engine,blob} from './engine.js?v=115';
import {LabRotors,drawLabRotors,drawStirBar} from './lab-rotors.js?v=122';
import {prepare,integrate,membrane,measure} from './softbody.js?v=115';
import {outlinesTouch} from './preparation-contact.js?v=115';
import {materialFor} from './physics-settings.js?v=115';

export const LAB_BOTTLE_ID='conical-flask';
export const LAB_BOTTLE_IDS=Object.freeze([LAB_BOTTLE_ID]);
export const isLabBottle=id=>id===LAB_BOTTLE_ID;
const STEP=1/120,SPACING=5.5,HEX_ROW=Math.sqrt(3)/2;
export const LIQUID_UNIT=SPACING**2*HEX_ROW;
const LIQUID_GRID_SIZE=(Math.ceil(360/SPACING)+2)*(Math.ceil(420/SPACING)+2);
export const MAX_LIQUID_PARTICLES=288;
const CONTACT_TIME=.22,REACTION_TIME=1.25;
function inBody(body,x,y){
  const nodes=body.nodes;if(!nodes)return false;
  let inside=false;
  for(let i=0,j=nodes.length-1;i<nodes.length;j=i++){
    const a=nodes[i],b=nodes[j];
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}
export function membraneArea(nodes){
  let area=0;
  for(let i=0,j=nodes.length-1;i<nodes.length;j=i++){
    area+=nodes[j].x*nodes[i].y-nodes[i].x*nodes[j].y;
  }
  return Math.abs(area)/2;
}
function samples(body,volume,contact){
  const points=[],box=body.bounds;
  const spacing=Math.max(SPACING,Math.sqrt(volume/(120*HEX_ROW)));
  for(let row=0,y=box.minY+spacing/2;y<box.maxY;y+=spacing*HEX_ROW,row++){
    for(let x=box.minX+spacing/2+(row%2)*spacing/2;x<box.maxX;x+=spacing){
      if(inBody(body,x,y))points.push({x,y,px:x,py:y});
    }
  }
  if(!points.length)points.push({x:body.x,y:body.y,px:body.x,py:body.y});
  const distance=p=>(p.x-contact.x)**2+(p.y-contact.y)**2;
  points.sort((a,b)=>distance(a)-distance(b));
  const portion=volume/points.length;
  for(const p of points){
    p.volume=portion;
    p.spacing=Math.sqrt(portion/HEX_ROW);
  }
  return points;
}
function membraneContact(body,x,y){
  let contact,distance=Infinity;
  for(let i=0,j=body.nodes.length-1;i<body.nodes.length;j=i++){
    const a=body.nodes[j],b=body.nodes[i],dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/Math.max(1e-6,dx*dx+dy*dy)));
    const point={x:a.x+t*dx,y:a.y+t*dy},d=(point.x-x)**2+(point.y-y)**2;
    if(d<distance){contact=point;distance=d;}
  }
  return contact;
}
// Pair nearby samples when the solver reaches its budget. The weighted centroid
// preserves both the amount of liquid and its average velocity.
export function compactLiquid(points){
  points.sort((a,b)=>{
    const rowA=Math.floor(a.y/16),rowB=Math.floor(b.y/16);
    return rowA-rowB||(rowA%2?b.x-a.x:a.x-b.x);
  });
  for(let i=0;i+1<points.length;i+=2){
    const a=points[i],b=points[i+1];
    const av=a.volume??LIQUID_UNIT,bv=b.volume??LIQUID_UNIT,volume=av+bv;
    const blend=bv/volume;
    const merged={
      x:a.x+(b.x-a.x)*blend,y:a.y+(b.y-a.y)*blend,
      px:a.px+(b.px-a.px)*blend,py:a.py+(b.py-a.py)*blend,
      volume,spacing:Math.sqrt(volume/HEX_ROW)
    };
    if(a.hot||b.hot)merged.hot=true;
    points[i/2]=merged;
  }
  if(points.length%2)points[Math.floor(points.length/2)]=points.at(-1);
  points.length=Math.ceil(points.length/2);
}

export class LabEngine extends Engine {
  constructor(seed,bottleId=LAB_BOTTLE_ID){
    if(!isLabBottle(bottleId))throw new RangeError('Lab requires a conical flask');
    super(seed,bottleId,'two');this.labMode=true;
  }
  newIncoming(){
    const incoming=super.newIncoming(),roll=this.randomUint()%100;
    if(this.score<=3000)return incoming;
    if(roll<5)return {...incoming,level:0,kind:'acid'};
    if(roll<10&&this.labLiquid)return {...incoming,level:0,kind:'rotor'};
    return incoming;
  }
}

// A special combine round with its own records, isolated from Classic saves and rooms.
export class LabSimulation {
  constructor({random=Math.random,seed,bottleId=LAB_BOTTLE_ID}={}){
    this.seed=seed;this.rotors=new LabRotors(random);this.reset({bottleId});
  }
  reset({bottleId=LAB_BOTTLE_ID}={}){
    this.engine=new LabEngine(this.seed??Date.now(),bottleId);this.drops=[];this.projectiles=[];this.reactions=[];this.liquid=[];this.bubbles=[];this.time=0;this.dissolved=0;this.notice='';
    this.rotors.reset();
    this.liquidWalls=Float64Array.from({length:421},(_,y)=>this.vessel.bottleLeftAt(y));
    this.liquidHeads=new Int32Array(LIQUID_GRID_SIZE);
    this.liquidLinks=new Int32Array(MAX_LIQUID_PARTICLES);
  }
  get vessel(){return this.engine.vessel;}
  get stirVessel(){
    if(!this.liquid.length)return null;
    let surface=Infinity;
    for(const p of this.liquid)surface=Math.min(surface,p.y);
    return {...this.vessel,water:{level:surface-4}};
  }
  get solids(){return this.engine.blobs;}
  get solidRotors(){return [...this.rotors.items,...this.projectiles.filter(p=>p.kind==='rotor')];}
  get liquidVolume(){return this.liquid.reduce((sum,p)=>sum+(p.volume??LIQUID_UNIT),0);}
  get canAdd(){
    const reserved=this.solids.reduce((sum,b)=>sum+Math.PI*this.engine.radius(b.level)**2,0)
      +this.reactions.reduce((sum,r)=>sum+r.volume*(1-r.emitted/r.points.length),0);
    return this.solids.length+this.reactions.length<4&&this.liquidVolume+reserved+150*LIQUID_UNIT<=720*LIQUID_UNIT;
  }
  addBlob(){
    if(!this.canAdd)return false;
    const b=blob(3,180,170);b.inBottle=true;b.hasEntered=true;this.solids.push(b);return true;
  }
  fire(angle=0,power=.25,origin=null,immediate=false){
    const source=this.engine.rack.find(b=>b.id===this.engine.selectedId);
    if(!source||this.projectiles.length>=18)return false;
    if(!this.engine.shoot(angle,power,immediate,origin))return false;
    if(source.kind){
      const shot=this.engine.blobs.pop();
      this.addProjectile(source.kind,source.power??1,shot.x,shot.y,shot.vx,shot.vy);
    }
    this.notice='';return true;
  }
  addProjectile(kind,power,x,y,vx=0,vy=0){
    const body=blob(0,x,y,vx,vy),radius=kind==='rotor'?rotorRadius(power):this.engine.radius(0);
    body.inBottle=false;body.kind=kind;body.restAspect=kind==='rotor'?{x:1,y:.28}:{x:1,y:1};body.renderRadius=radius;
    prepare(body,radius,STEP);measure(body,STEP);
    const projectile={kind,power,x,y,vx,vy,life:7,angle:0,entered:false,body,radius};
    this.projectiles.push(projectile);
    return projectile;
  }
  deductScore(points){
    this.engine.labBest=Math.max(this.engine.labBest??0,this.engine.score);
    this.engine.score=Math.max(0,this.engine.score-points);
  }
  cancelFusion(target){
    const group=target.fuse?.id;
    if(group)for(const b of this.solids)if(b.fuse?.id===group)delete b.fuse;
  }
  dissolve(target,contact,acid=null){
    const volume=membraneArea(target.nodes);
    this.deductScore(this.engine.value(target.level));
    this.cancelFusion(target);
    this.engine.blobs=this.solids.filter(b=>b!==target);
    this.reactions.push({body:target,contact,acid,time:0,volume,points:samples(target,volume,contact),emitted:0});
  }
  addLiquidPoint(point){
    if(this.liquid.length>=MAX_LIQUID_PARTICLES)compactLiquid(this.liquid);
    this.liquid.push(point);
  }
  releaseLiquid(body,volume,hot=false){
    for(const point of samples(body,volume,body))this.addLiquidPoint(point,hot);
  }
  evaporateLiquid(volume){
    const total=this.liquidVolume,removed=Math.min(total,volume);
    if(removed===total)this.liquid.length=0;
    else {
      const fraction=1-removed/total;
      for(const p of this.liquid){
        p.volume=(p.volume??LIQUID_UNIT)*fraction;
        p.spacing=Math.sqrt(p.volume/HEX_ROW);
      }
    }
    return removed;
  }
  captureRotor(projectile){
    const medium=this.stirVessel;
    return !!medium&&projectile.y>=medium.water.level&&this.rotors.spawn(medium,projectile);
  }
  stepProjectiles(dt){
    for(const p of this.projectiles){
      const old=p.kind==='acid'?p.body.nodes.map(({x,y})=>({x,y})):null;
      const before=p.body.bounds;p.life-=dt;if(p.kind!=='rotor')p.angle+=dt*2;p.body.age+=dt;
      const material=p.kind==='acid'?materialFor(this.engine.physics):{drag:.3,edge:.95,bend:.95,recovery:.15};
      this.vessel.bottleWalls(p.body);integrate(p.body,dt,material);
      for(let i=0;i<3;i++){membrane(p.body,p.radius,material);this.vessel.bottleWalls(p.body);}
      measure(p.body,dt);p.x=p.body.x;p.y=p.body.y;p.vx=p.body.vx;p.vy=p.body.vy;
      if(this.vessel.updateBottleState(p.body)){p.life=0;this.notice='Aim through an opening to use the item.';continue;}
      if(p.kind==='acid'&&this.solids.length){
        const after=p.body.bounds;
        const targets=this.solids.filter(b=>b.nodes&&
          b.bounds.minX<=Math.max(before.maxX,after.maxX)+.7&&b.bounds.maxX>=Math.min(before.minX,after.minX)-.7&&
          b.bounds.minY<=Math.max(before.maxY,after.maxY)+.7&&b.bounds.maxY>=Math.min(before.minY,after.minY)-.7);
        if(targets.length){
          const distance=Math.max(...old.map((n,i)=>Math.hypot(p.body.nodes[i].x-n.x,p.body.nodes[i].y-n.y)));
          const steps=Math.max(1,Math.ceil(distance/2));
          // Check the entire swept outline and keep its first contact pose for the flash.
          for(let i=0;i<=steps;i++){
            const nodes=old.map((n,k)=>{
              const x=n.x+(p.body.nodes[k].x-n.x)*i/steps,y=n.y+(p.body.nodes[k].y-n.y)*i/steps;
              return {x,y,px:x,py:y};
            });
            const acid={...p.body,nodes};
            measure(acid,dt);
            const target=targets.find(b=>outlinesTouch(acid,b,.7));
            if(!target)continue;
            this.dissolve(target,membraneContact(target,acid.x,acid.y),acid);
            p.life=0;
            break;
          }
        }
        if(!p.life)continue;
      }
      if(p.body.hasEntered)p.entered=true;
      if(p.entered){
        if(p.kind==='rotor')p.life=7;
        if(p.kind==='rotor'&&this.captureRotor(p)){p.life=0;continue;}
        if(p.body.bounds.maxY>=this.vessel.BOTTLE_FLOOR-3){
          if(p.kind==='acid')p.life=0;
          else {p.life=7;p.angle=0;}
        }
      }
      if(p.y>460||p.x<-40||p.x>400){p.life=0;this.notice='Aim through an opening to use the item.';}
    }
    this.projectiles=this.projectiles.filter(p=>p.life>0);
  }
  pour(x){
    if(this.drops.length||this.reactions.length)return false;
    const candidates=this.solids.filter(b=>b.nodes);
    const target=Number.isFinite(x)?candidates.filter(b=>x>=b.bounds.minX&&x<=b.bounds.maxX).sort((a,b)=>a.bounds.minY-b.bounds.minY)[0]:candidates.toSorted((a,b)=>a.bounds.minY-b.bounds.minY)[0];
    if(!target)return false;
    const dropX=Number.isFinite(x)?Math.max(target.bounds.minX+2,Math.min(target.bounds.maxX-2,x)):target.x;
    this.drops.push({x:dropX,y:target.bounds.minY-32,vy:45,life:2});return true;
  }
  stir(){
    for(const p of this.liquid){p.px=p.x+(p.x<180?-2.5:2.5);p.py=p.y+1.1;}
  }
  step(dt){
    if(!Number.isFinite(dt)||dt<=0||dt>1/30)return;
    this.time+=dt;const medium=this.stirVessel;
    this.engine.labLiquid=!!medium;
    this.engine.labFluid=liquidMedium(this.liquid,this.engine.heatedLab);
    if(medium)this.rotors.advance(dt,medium);
    const surface=this.liquid.length?{...medium.water,levelAt:this.engine.labFluid?.levelAt}:null;
    this.rotors.stir(this.liquid,dt,surface);
    for(const b of this.solids)this.rotors.stirBody(b,dt,surface);
    const events=this.engine.step(dt);this.stepProjectiles(dt);
    for(const drop of this.drops){
      const oldY=drop.y;drop.vy+=680*dt;drop.y+=drop.vy*dt;drop.life-=dt;
      // Sweep the fall, so a fast drop cannot skip a thin membrane.
      const target=this.solids.find(b=>{for(let y=oldY;y<=drop.y+2;y+=1)if(inBody(b,drop.x,y))return true;return false;});
      if(target){
        this.dissolve(target,membraneContact(target,drop.x,drop.y));drop.life=0;
      }
    }
    this.drops=this.drops.filter(d=>d.life>0);
    for(const r of this.reactions){
      r.time+=dt;
      const progress=Math.max(0,Math.min(1,(r.time-CONTACT_TIME)/(REACTION_TIME-CONTACT_TIME)));
      const count=Math.floor(r.points.length*progress);
      while(r.emitted<count){
        const p=r.points[r.emitted++];
        this.addLiquidPoint({...p,px:p.x+Math.sin(r.emitted*2.4)*.5,py:p.y-.3});
      }
      if(Math.floor((r.time-dt)*24)!==Math.floor(r.time*24)){
        const x=r.contact.x+Math.sin(r.time*47)*Math.min(18,r.body.renderRadius*.5);
        this.bubbles.push({x,y:r.contact.y,life:.7});
      }
      if(r.time>=REACTION_TIME)this.dissolved++;
    }
    this.reactions=this.reactions.filter(r=>r.time<REACTION_TIME);
    for(const b of this.bubbles){b.y-=28*dt;b.life-=dt;}this.bubbles=this.bubbles.filter(b=>b.life>0);
    this.stepLiquid(dt);
    const heated=this.engine.heatedLab;
    collideRotors(this.solidRotors,this.solids,this.liquid,this.vessel,dt,heated,heated?p=>this.confine(p):undefined);
    return events;
  }
  confine(p,ceiling=this.vessel.BOTTLE_MOUTH+4){
    const floor=this.vessel.BOTTLE_FLOOR-3;
    const y=Math.max(ceiling,Math.min(floor,p.y));
    const row=Math.floor(y),walls=this.liquidWalls;
    const left=walls[row]+(walls[row+1]-walls[row])*(y-row)+4;
    const x=Math.max(left,Math.min(360-left,p.x));
    if(y!==p.y){p.py=y+(p.y-p.py)*.03;p.y=y;}
    if(x!==p.x){p.px=x+(p.x-p.px)*.08;p.x=x;}
  }
  stepLiquid(dt){
    const points=this.liquid;
    if(!points.length)return;
    const dragX=Math.exp(-1.6*dt),dragY=Math.exp(-.4*dt),gravity=680*dt*dt;
    let cell=SPACING;
    for(const p of points){
      cell=Math.max(cell,p.spacing??SPACING);
      const dx=Math.max(-4,Math.min(4,(p.x-p.px)*dragX));
      const dy=Math.max(-4,Math.min(4,(p.y-p.py)*dragY));
      p.px=p.x;p.py=p.y;p.x+=dx;p.y+=dy+gravity;this.confine(p);
    }
    if(points.length>this.liquidLinks.length)this.liquidLinks=new Int32Array(points.length);
    const heads=this.liquidHeads,links=this.liquidLinks,columns=Math.ceil(360/cell)+2;
    const rows=Math.ceil(420/cell)+2;
    // Reuse numeric buckets for short-range pressure, without allocating grid
    // keys, buckets or temporary arrays on every physics step.
    for(let pass=0;pass<3;pass++){
      heads.fill(-1,0,columns*rows);
      for(let i=0;i<points.length;i++){
        const p=points[i],cx=Math.floor(p.x/cell)+1,cy=Math.floor(p.y/cell)+1;
        const pSpacing=p.spacing??SPACING,pVolume=p.volume??LIQUID_UNIT;
        for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++){
          for(let j=heads[y*columns+x];j>=0;j=links[j]){
            const q=points[j],dx=p.x-q.x,dy=p.y-q.y;
            const gap=(pSpacing+(q.spacing??SPACING))/2,d2=dx*dx+dy*dy;
            if(d2>=gap*gap)continue;
            const d=Math.sqrt(d2),push=(gap-d)*.96;
            const nx=d>.0001?dx/d:1,ny=d>.0001?dy/d:0;
            const qVolume=q.volume??LIQUID_UNIT,share=qVolume/(pVolume+qVolume);
            p.x+=nx*push*share;p.y+=ny*push*share;
            q.x-=nx*push*(1-share);q.y-=ny*push*(1-share);
          }
        }
        const key=cy*columns+cx;links[i]=heads[key];heads[key]=i;
      }
      for(const p of points)this.confine(p);
    }
  }
}

export function createLabRenderer(drawBlob,reduced=false){
  function clip(ctx,sim){ctx.beginPath();sim.vessel.bottleOutline.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.clip();}
  return {
    contents(ctx,sim){
      ctx.save();clip(ctx,sim);
      for(const r of sim.reactions){
        const t=Math.max(0,Math.min(1,(r.time-CONTACT_TIME)/(REACTION_TIME-CONTACT_TIME))),b=r.body;
        ctx.save();ctx.translate(b.x,b.bounds.maxY);ctx.scale(1+t*.12,1-t*.8);ctx.translate(-b.x,-b.bounds.maxY);drawBlob(b,1-t,ctx);ctx.restore();
      }
      if(sim.liquid.length){
        let top=sim.vessel.BOTTLE_FLOOR;
        for(const p of sim.liquid)top=Math.min(top,p.y-(p.spacing??SPACING));
        const fill=ctx.createLinearGradient(0,top,0,sim.vessel.BOTTLE_FLOOR);
        fill.addColorStop(0,'#f5c6a1');fill.addColorStop(1,'#df9a79');
        ctx.fillStyle=fill;
        ctx.beginPath();
        for(const p of sim.liquid){
          const radius=(p.spacing??SPACING)*.76;
          ctx.moveTo(p.x+radius,p.y);ctx.arc(p.x,p.y,radius,0,Math.PI*2);
        }
        ctx.fill();
        if(!reduced&&sim.engine.heatedLab&&sim.rotors.stirring){
          ctx.save();ctx.clip();ctx.strokeStyle='#fff5dbb0';ctx.lineWidth=1.3;ctx.lineCap='round';
          ctx.beginPath();
          for(let i=0;i<sim.liquid.length;i+=Math.ceil(sim.liquid.length/18)){
            const p=sim.liquid[i],dx=p.x-p.px,dy=p.y-p.py;
            if(dx*dx+dy*dy<.016)continue;
            ctx.moveTo(p.x-dx*7,p.y-dy*7);ctx.lineTo(p.x,p.y);
          }
          ctx.stroke();ctx.restore();
        }
      }
      if(!reduced){ctx.strokeStyle='#fff3d590';for(const b of sim.bubbles){ctx.globalAlpha=b.life/.7;ctx.beginPath();ctx.arc(b.x,b.y,2+(1-b.life/.7)*2,0,Math.PI*2);ctx.stroke();}}ctx.globalAlpha=1;
      drawLabRotors(ctx,sim.rotors,reduced);ctx.restore();
    },
    items(ctx,sim){
      for(const p of sim.projectiles){ctx.save();if(p.entered)clip(ctx,sim);if(p.kind==='rotor')drawStirBar(ctx,p.x,p.y,p.angle,p.power);else drawBlob(p.body,1,ctx);ctx.restore();}
      for(const r of sim.reactions){
        if(r.time>.42)continue;
        const t=r.time/.42,{x,y}=r.contact;
        ctx.save();clip(ctx,sim);
        if(r.acid)drawBlob(r.acid,Math.max(0,1-r.time/.3),ctx);
        ctx.globalAlpha=1-t;ctx.strokeStyle='#f5ffd0';ctx.lineWidth=3;
        ctx.beginPath();ctx.arc(x,y,reduced?8:4+t*23,0,Math.PI*2);ctx.stroke();
        if(!reduced){
          ctx.fillStyle='#d8f48e';ctx.beginPath();
          for(let i=0;i<8;i++){
            const angle=i*Math.PI/4,reach=6+t*(16+i%3*4);
            const sx=x+Math.cos(angle)*reach,sy=y+Math.sin(angle)*reach;
            ctx.moveTo(sx+2,sy);ctx.arc(sx,sy,2,0,Math.PI*2);
          }
          ctx.fill();
        }
        ctx.restore();
      }
    }
  };
}
