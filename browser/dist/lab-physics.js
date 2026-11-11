import {separateBodies,measure,overlap} from './softbody.js?v=115';
import {rotorRadius} from './lab-rotors.js?v=122';

// Local liquid columns support a floating membrane without extending a tiny
// puddle across the whole bottle.
export function liquidMedium(particles,heated=false){
  if(!particles.length)return undefined;
  const columns=Array.from({length:45},()=>[]);
  for(const p of particles){
    const i=Math.max(0,Math.min(44,Math.floor(p.x/8)));
    // Compacted droplets cover more than one neighboring column.
    const reach=heated?Math.max(1,Math.ceil((p.spacing??5.5)*.76/8)):1;
    for(let j=Math.max(0,i-reach);j<=Math.min(44,i+reach);j++)columns[j].push(p.y);
  }
  const tops=columns.map(ys=>{
    ys.sort((a,b)=>a-b);
    return ys.length>=3?ys[Math.floor(ys.length*.08)]-3:Infinity;
  });
  return {level:Math.min(...tops),buoyancy:1120,drag:3.8,uniformLift:heated,
    levelAt(x){const i=Math.max(0,Math.min(44,Math.floor(x/8)));return tops[i];}};
}

// The collider follows the same rounded capsule used by the renderer, rather
// than a circular placeholder. A resident is magnetically held in the center.
export function rotorBody(rotor){
  const radius=rotorRadius(rotor.power??1),h=radius*.28,stem=radius-h,c=Math.cos(rotor.angle),s=Math.sin(rotor.angle);
  const nodes=Array.from({length:24},(_,i)=>{
    const a=i/24*Math.PI*2,x=Math.cos(a)*h+(Math.cos(a)>=0?stem:-stem),y=Math.sin(a)*h;
    const px=rotor.x+x*c-y*s,py=rotor.y+x*s+y*c;
    return {x:px,y:py,px,py};
  });
  const body={nodes,kinematic:true,renderRadius:radius};measure(body,1/120);return body;
}

// Sweep the falling droplet through the capsule's height. Move it around the
// closest open side without reversing its downward motion.
export function divertDroplet(point,bar,vessel,previousY=point.py){
  const {minX,maxX,minY,maxY}=bar.bounds;
  const radius=(point.spacing??5.5)*.5;
  const start=Math.max(minY,previousY),end=Math.min(maxY,point.y);
  if(start>=end||point.x<=minX-radius||point.x>=maxX+radius)return;
  const y=(start+end)/2,nodes=bar.nodes;
  let left=Infinity,right=-Infinity;
  for(let i=0,j=nodes.length-1;i<nodes.length;j=i++){
    const a=nodes[j],b=nodes[i];
    if((a.y>y)===(b.y>y))continue;
    const x=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
    left=Math.min(left,x);right=Math.max(right,x);
  }
  left-=radius;right+=radius;
  if(point.x<=left||point.x>=right)return;
  const wall=vessel.bottleLeftAt(point.y)+4;
  if(left<wall&&right>360-wall)return;
  const goLeft=left>=wall&&(right>360-wall||point.x-left<right-point.x);
  point.x=goLeft?left:right;point.px=point.x;
}

export function collideRotors(rotors,solids,liquid,vessel,dt,pushable=false,confineLiquid){
  for(const rotor of rotors){
    // Heated Lab bars can move in response to a blob. Free bars keep their
    // simulated membrane and momentum; the magnet supplies the next movement
    // for a captured capsule.
    const freeBody=pushable?rotor.body:null;
    const rigid=freeBody??rotorBody(rotor);
    if(pushable&&!freeBody){
      rigid.kinematic=false;rigid.inBottle=true;rigid.hasEntered=true;
      for(const p of rigid.nodes)p.bottleSide=true;
    }
    let contact=false;
    for(const b of solids){
      if(!b.nodes||b.spilled||!overlap(b,rigid))continue;
      contact=true;
      separateBodies([b,rigid],body=>body.renderRadius,body=>{if(!body.kinematic)vessel.bottleWalls(body);},3);
      measure(b,dt);
    }
    if(pushable&&contact){
      rotor.x=rigid.x;rotor.y=rigid.y;
      if(freeBody){rotor.vx=rigid.vx;rotor.vy=rigid.vy;}
    }
    const radius=rigid.renderRadius,h=radius*.28,stem=radius-h,c=Math.cos(rotor.angle),s=Math.sin(rotor.angle);
    for(const p of liquid){
      const dx=p.x-rotor.x,dy=p.y-rotor.y,x=dx*c+dy*s,y=-dx*s+dy*c,q=Math.max(-stem,Math.min(stem,x));
      const ex=x-q,d=Math.hypot(ex,y),gap=h+2.5;
      if(d>=gap)continue;
      const nx=d>.0001?ex/d:0,ny=d>.0001?y/d:-1,move=gap-d;
      const mx=(nx*c-ny*s)*move,my=(nx*s+ny*c)*move;
      p.x+=mx;p.px+=mx;p.y+=my;p.py+=my;
      confineLiquid?.(p);
    }
  }
}
