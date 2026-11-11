import {LabSimulation, LIQUID_UNIT, MAX_LIQUID_PARTICLES, compactLiquid, membraneArea} from './lab.js?v=122';
import {LabRotors, rotorRadius} from './lab-rotors.js?v=122';
import {measure} from './softbody.js?v=115';
import {divertDroplet, rotorBody} from './lab-physics.js?v=122';
import {STEAM_OUTLINES} from './steam-shapes.js?v=118';

const FLOOR_EXPOSURE=2, LIQUID_EXPOSURE=4, BOIL_DELAY=2;
const EPSILON=1e-8;
const RIM_MARGIN=5, LAYER_DEPTH=16, MIN_LAYER_FILL=.36, OVERFLOW_DWELL=.12;

class ConsoleRotors extends LabRotors {
  reset(){
    super.reset();
    this.enabled=false;
  }
  get stirring(){return !!this.resident&&!!this.enabled;}
  get envelope(){return 1;}
  center(vessel){
    const radius=rotorRadius(this.resident?.power??this.incoming?.power??1);
    return {x:180,y:vessel.BOTTLE_FLOOR-radius-2};
  }
  spawn(vessel,origin){return this.enabled&&super.spawn(vessel,origin);}
  advance(dt,vessel){
    this.floor=vessel.BOTTLE_FLOOR;
    if(!this.enabled){this.phase=this.resident?'idle':'waiting';return;}
    super.advance(dt,vessel);
    if(this.incoming)this.phase='entering';
    else if(this.resident)this.phase='stirring';
  }
  currentAt(x,y,water){
    if(!water||!this.stirring)return {vx:0,vy:0};
    const localSurface=water.levelAt?.(x);
    const surface=Number.isFinite(localSurface)?localSurface:water.level;
    if(y<surface)return {vx:0,vy:0};
    // The surface moves toward the bar, with a return flow along the floor.
    // Scale vertical travel to the depth of the pool to keep it in the glass.
    const across=Math.max(-1,Math.min(1,(x-this.resident.x)/140));
    const depth=Math.max(6,this.floor-surface-3);
    const down=Math.max(0,Math.min(1,(y-surface-3)/depth));
    const speed=235+52*Math.log2(this.power);
    return {
      vx:-speed*across*(1-across*across)*(1-2*down),
      vy:speed*Math.min(.8,depth/52)*(1-3*across*across)*down*(1-down)
    };
  }
  stirBody(body,dt,water){
    if(!water||!this.stirring||!body.nodes||!body.hasEntered||body.spilled||body.bounds.maxY>=this.floor-1) return;
    // Apply surface drag to the whole floating body so it drifts without
    // stretching the immersed part away from the rest of the membrane.
    let wet=0;
    for(const p of body.nodes)if(p.y>=(water.levelAt?.(p.x)??water.level))wet++;
    if(!wet)return;
    const maxSpeed=82+22*Math.log2(this.power);
    const target=Math.max(-maxSpeed,Math.min(maxSpeed,(this.resident.x-body.x)*2.6));
    const change=(target-body.vx)*Math.min(1,wet/6)*(1-Math.exp(-5*dt))*dt;
    for(const p of body.nodes)p.px-=change;
  }
}

export class HeatedLabSimulation extends LabSimulation {
  constructor(options={}){
    super(options);
    this.random=options.random??Math.random;
    this.rotors=new ConsoleRotors(this.random);
  }
  reset(options){
    super.reset(options);
    this.engine.heatedLab=true;
    this.heating=false;
    this.resetBoil();
    this.exposure=new WeakMap();
    this.steam=[];
    this.fallingLiquid=[];
    this.liquidSpill=null;
    this.overflowTime=0;
    this.rimLevel=this.vessel.BOTTLE_MOUTH+RIM_MARGIN;
    const depth=this.vessel.BOTTLE_FLOOR-this.rimLevel;
    const layers=Math.ceil(depth/LAYER_DEPTH);
    this.layerDepth=depth/layers;
    this.layerVolume=new Float64Array(layers);
    this.layerMinimum=Float64Array.from({length:layers},(_,i)=>{
      const y=this.rimLevel+(i+.5)*this.layerDepth;
      return (360-2*this.vessel.bottleLeftAt(y))*this.layerDepth*MIN_LAYER_FILL;
    });
  }
  get stirVessel(){
    return super.stirVessel??{...this.vessel,water:{level:this.vessel.BOTTLE_FLOOR-12}};
  }
  captureRotor(projectile){
    const vessel=this.vessel;
    // Let unpowered bars fall and collide. The magnet may pick up a bar
    // only after its whole body has cleared the mouth.
    if(!this.rotors.enabled)return false;
    if(projectile.body.bounds.minY<vessel.BOTTLE_MOUTH+2)return false;
    if(!projectile.body.nodes.every(p=>vessel.insideBottle(p.x,p.y,.1)))return false;
    return this.rotors.spawn(this.stirVessel,projectile);
  }
  liquidLandingAt(x){
    return Math.min(this.vessel.BOTTLE_FLOOR-3,this.engine.labFluid?.levelAt(x)??Infinity);
  }
  addLiquidPoint(point,hot=false){
    if(point.y>=this.liquidLandingAt(point.x)){
      this.collectLiquid(point,hot);
      return;
    }
    if(this.fallingLiquid.length>=MAX_LIQUID_PARTICLES)compactLiquid(this.fallingLiquid);
    // Falling melt carries its volume, but cannot fill or push the pool from
    // above. Discard any upward impulse from the reaction animation.
    this.fallingLiquid.push({...point,px:point.x,py:point.y,hot});
  }
  collectLiquid(point,hot){
    this.confine(point);
    point.px=point.x;point.py=point.y;
    delete point.hot;
    super.addLiquidPoint(point);
    if(hot&&this.heating)this.boiling=true;
  }
  advanceFallingLiquid(dt){
    const drops=this.fallingLiquid;
    if(!drops.length)return;
    const bars=this.solidRotors.map(rotorBody);
    let remaining=0;
    for(const p of drops){
      const speed=Math.min(8,Math.max(0,p.y-p.py));
      const previousY=p.y;
      p.py=p.y;p.y+=speed+680*dt*dt;
      this.confine(p);
      for(const bar of bars)divertDroplet(p,bar,this.vessel,previousY);
      if(p.y>=this.liquidLandingAt(p.x))this.collectLiquid(p,p.hot);
      else drops[remaining++]=p;
    }
    drops.length=remaining;
  }
  confine(p){super.confine(p,this.vessel.BOTTLE_MOUTH);}
  checkLiquidLevel(dt){
    const atRim=this.liquid.find(p=>p.y-(p.spacing??5.5)*.76<=this.rimLevel);
    if(!atRim){this.overflowTime=0;return;}
    // Measure liquid across the full depth of the flask. A droplet near the
    // mouth cannot stand in for the pool when the layers below it are empty.
    const volumes=this.layerVolume,depth=this.layerDepth,top=this.rimLevel;
    volumes.fill(0);
    for(const p of this.liquid){
      const radius=(p.spacing??5.5)*.76;
      const min=p.y-radius,max=p.y+radius;
      const start=Math.max(0,Math.floor((min-top)/depth));
      const end=Math.min(volumes.length-1,Math.floor((max-top)/depth));
      const volumePerHeight=(p.volume??LIQUID_UNIT)/(2*radius);
      for(let i=start;i<=end;i++){
        const boundary=top+i*depth;
        const overlap=Math.min(max,boundary+depth)-Math.max(min,boundary);
        volumes[i]+=volumePerHeight*Math.max(0,overlap);
      }
    }
    if(!volumes.every((volume,i)=>volume>=this.layerMinimum[i])){this.overflowTime=0;return;}
    this.overflowTime+=dt;
    if(this.overflowTime<OVERFLOW_DWELL)return;
    this.liquidSpill={x:atRim.x,y:this.vessel.BOTTLE_MOUTH,age:0};
    this.engine.over=true;
    this.engine.endReason='liquid-spill';
  }
  animateLiquidSpill(dt){if(this.liquidSpill)this.liquidSpill.age+=dt;}
  get liquidUnits(){return this.liquidVolume/LIQUID_UNIT;}
  resetBoil(){
    this.boiling=false;
    this.warmTime=0;
    this.evaporationTime=0;
  }
  setHeating(on){
    this.heating=!!on;
    if(!this.heating){
      this.resetBoil();
      this.exposure=new WeakMap();
    }
  }
  setStirring(on){
    if(!on&&this.rotors.enabled){
      for(const bar of this.rotors.items){
        const p=this.addProjectile('rotor',bar.power,bar.x,bar.y);
        p.entered=true;p.body.inBottle=true;p.body.hasEntered=true;
        for(const node of p.body.nodes)node.bottleSide=true;
      }
      this.rotors.incoming=null;
      this.rotors.resident=null;
      this.rotors.phase='waiting';
    }
    this.rotors.enabled=!!on;
  }
  heatBlob(body,atFloor,dt){
    const oldValue=this.engine.value(body.level);
    const before=membraneArea(body.nodes);
    if(!before)return;
    this.cancelFusion(body);
    if(body.level===0){
      this.releaseLiquid(body,before,true);
      this.engine.blobs=this.solids.filter(b=>b!==body);
      this.deductScore(oldValue);
    }else{
      // Hold a bottom blob against the plate as it shrinks. Keep the center of
      // a floating blob fixed and preserve each membrane point's velocity.
      const radius=this.engine.radius(body.level-1);
      const ratio=Math.min(1,radius/body.renderRadius);
      const lost=before*(1-ratio*ratio);
      if(lost>0)this.releaseLiquid(body,lost,true);
      const baseY=atFloor?body.bounds.maxY:body.y;
      for(const point of body.nodes){
        const dx=(point.x-body.x)*(ratio-1),dy=(point.y-baseY)*(ratio-1);
        point.x+=dx;point.px+=dx;
        point.y+=dy;point.py+=dy;
      }
      body.level--;
      body.renderRadius=radius;
      delete body.grow;
      delete body.ejection;
      measure(body,dt);
      this.deductScore(oldValue-this.engine.value(body.level));
    }
    if(this.liquid.length)this.boiling=true;
  }
  step(dt){
    const events=super.step(dt);
    if(!events)return events;
    for(const gas of this.steam){gas.age+=dt;gas.x+=gas.drift*dt;gas.y-=34*dt;}
    this.steam=this.steam.filter(gas=>gas.age<1.45);
    if(!this.liquid.length)this.resetBoil();
    const wasBoiling=this.boiling;
    if(!this.engine.over){
      this.advanceFallingLiquid(dt);
      this.checkLiquidLevel(dt);
    }
    if(!this.heating||this.engine.over)return events;
    if(!this.boiling&&this.liquid.length){
      this.warmTime+=dt;
      if(this.warmTime+EPSILON>=BOIL_DELAY)this.boiling=true;
    }
    const fluid=wasBoiling?this.engine.labFluid:null;
    for(const body of this.solids){
      if(!body.nodes||!body.hasEntered||body.spilled)continue;
      const atFloor=body.bounds.maxY>=this.vessel.BOTTLE_FLOOR-1;
      const submerged=!atFloor&&fluid&&body.nodes.some(p=>p.y>=fluid.levelAt(p.x));
      const interval=atFloor?FLOOR_EXPOSURE:submerged?LIQUID_EXPOSURE:0;
      if(!interval){this.exposure.delete(body);continue;}
      const exposure=this.exposure.get(body)??{interval,time:0};
      if(exposure.interval!==interval){exposure.interval=interval;exposure.time=0;}
      exposure.time+=dt;
      this.exposure.set(body,exposure);
      if(exposure.time+EPSILON>=interval){
        exposure.time=0;
        this.heatBlob(body,atFloor,dt);
      }
    }
    if(wasBoiling&&this.liquid.length){
      this.evaporationTime+=dt;
      if(this.evaporationTime+EPSILON>=1){
        this.evaporationTime=Math.max(0,this.evaporationTime-1);
        const amount=(2+Math.floor(this.random()*7))*LIQUID_UNIT;
        const removed=this.evaporateLiquid(amount);
        for(let i=0;i<Math.ceil(removed/(2*LIQUID_UNIT));i++){
          this.steam.push({x:180+(this.random()-.5)*40+(i%2?1:-1)*i*4,y:this.vessel.BOTTLE_MOUTH-4-i*6,
            drift:(this.random()-.5)*33,radius:11+this.random()*5,age:i*.1,
            shape:Math.floor(this.random()*STEAM_OUTLINES.length)});
        }
        if(!this.liquid.length)this.resetBoil();
      }
      if(this.liquid.length&&Math.floor((this.time-dt)*8)!==Math.floor(this.time*8)){
        const p=this.liquid[Math.floor(this.random()*this.liquid.length)];
        this.bubbles.push({x:p.x,y:p.y,life:.7});
      }
    }
    return events;
  }
}

let steamPaths;
function drawSteam(ctx,steam){
  if(!steam.length)return;
  steamPaths??=STEAM_OUTLINES.map(outline=>new Path2D(outline));
  for(const gas of steam){
    const {x,y}=gas,r=gas.radius*(.85+gas.age*.52);
    ctx.globalAlpha=.96*Math.min(1,(1.45-gas.age)/.7);
    ctx.save();ctx.translate(x,y);ctx.scale(r,r);
    const fill=ctx.createRadialGradient(0,0,0,0,0,1.1);
    fill.addColorStop(0,'#fffefc');fill.addColorStop(.56,'#f2f6fc');fill.addColorStop(1,'#c5d9e5');
    ctx.fillStyle=fill;ctx.strokeStyle='#8eacb9';ctx.lineWidth=1/r;
    const path=steamPaths[gas.shape];
    ctx.fill(path);ctx.stroke(path);ctx.restore();
    ctx.fillStyle='#637f89';ctx.beginPath();
    ctx.arc(x-r*.22,y+r*.07,1,0,Math.PI*2);ctx.moveTo(x+r*.22+1,y+r*.07);ctx.arc(x+r*.22,y+r*.07,1,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#637f89';ctx.beginPath();ctx.arc(x,y+r*.13,r*.15,.2,Math.PI-.2);ctx.stroke();
  }
}

export function drawHeatedEffects(ctx,sim){
  ctx.save();
  if(sim.fallingLiquid?.length){
    ctx.save();sim.vessel.trace(ctx,true);ctx.clip();
    ctx.fillStyle='#edb08a';ctx.beginPath();
    for(const p of sim.fallingLiquid){
      const radius=(p.spacing??5.5)*.5;
      const height=radius+Math.min(radius,Math.max(0,p.y-p.py));
      ctx.moveTo(p.x+radius,p.y);ctx.ellipse(p.x,p.y,radius,height,0,0,Math.PI*2);
    }
    ctx.fill();ctx.restore();
  }
  drawSteam(ctx,sim.steam);
  if(sim.liquidSpill){
    const {x,y,age}=sim.liquidSpill;
    ctx.globalAlpha=Math.max(0,1-age*.65);ctx.fillStyle='#eeb28d';
    for(let i=0;i<5;i++){
      const dx=(i-2)*48*age,dy=-(80+i*9)*age+160*age*age;
      ctx.beginPath();ctx.ellipse(x+dx,y+dy,4-i*.4,5-i*.4,0,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}
