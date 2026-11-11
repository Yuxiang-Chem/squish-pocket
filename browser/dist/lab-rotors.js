export const MAX_ROTOR_POWER=16;
export const STIR_DURATION=3.2;
export const rotorRadius=power=>13+Math.log2(Math.max(1,power))*3;

// Lab-only magnetic rotors. Their random stream never touches game seeds.
export class LabRotors {
  constructor(random=Math.random){this.random=random;this.reset();}
  reset(){this.resident=null;this.incoming=null;this.serial=0;this.merges=0;this.phase='waiting';this.remaining=0;}
  get power(){return this.resident?.power??0;}
  get active(){return this.resident;}
  get stirring(){return !!this.resident&&this.remaining>0;}
  get items(){return [this.resident,this.incoming].filter(Boolean);}
  center(vessel){return {x:180,y:(vessel.water.level+vessel.BOTTLE_FLOOR)/2};}
  spawn(vessel,origin=null){
    if(!vessel.water||this.incoming)return false;
    const radius=rotorRadius(1),y=vessel.BOTTLE_MOUTH+radius+4;
    const left=Math.max(vessel.bottleLeftAt(y-radius),vessel.bottleLeftAt(y+radius))+radius+4;
    this.incoming={id:++this.serial,power:Math.max(1,Math.min(MAX_ROTOR_POWER,origin?.power??1)),x:left+this.random()*(360-left*2),y,angle:this.random()*Math.PI*2,alpha:1};
    if(origin&&vessel.insideBottle(origin.x,origin.y)){this.incoming.x=origin.x;this.incoming.y=origin.y;}
    this.phase='entering';return true;
  }
  advance(dt,vessel){
    if(!vessel.water||!Number.isFinite(dt)||dt<=0||dt>1/30)return;
    this.remaining=Math.max(0,this.remaining-dt);
    if(this.resident){const c=this.center(vessel),t=Math.min(1,dt*5);this.resident.x+=(c.x-this.resident.x)*t;this.resident.y+=(c.y-this.resident.y)*t;if(this.stirring)this.resident.angle=(this.resident.angle+(1.7+Math.log2(this.power)*.55)*dt*this.envelope)%(Math.PI*2);}
    if(this.incoming){
      const r=this.incoming,c=this.center(vessel),dx=c.x-r.x,dy=c.y-r.y,d=Math.hypot(dx,dy),distance=180*dt;
      r.angle=(r.angle+3*dt)%(Math.PI*2);
      if(d<=distance){
        if(this.resident){this.resident.power=Math.min(MAX_ROTOR_POWER,this.power+r.power);this.merges++;}
        else this.resident={id:r.id,power:r.power,...c,angle:r.angle,alpha:1};
        this.incoming=null;this.remaining=STIR_DURATION;this.phase='stirring';
      }else{r.x+=dx/d*distance;r.y+=dy/d*distance;}
    }
    if(!this.incoming&&this.resident&&!this.stirring)this.phase='idle';
  }
  get envelope(){const elapsed=STIR_DURATION-this.remaining;return Math.min(1,elapsed/.35,this.remaining/.8);}
  currentAt(x,y,water){
    if(!water||y<=water.level||!this.stirring)return {vx:0,vy:0};
    const r=this.active,level=Math.log2(r.power),dx=x-r.x,dy=y-r.y,d=Math.max(12,Math.hypot(dx,dy));
    const speed=this.envelope*(25+level*13)*Math.exp(-((d/(90+level*18))**2))*Math.min(1,(y-water.level)/18);
    const vx=-dy/d*speed,vy=dx/d*speed;
    const scale=Math.min(1,180/Math.max(1,Math.hypot(vx,vy)));return {vx:vx*scale,vy:vy*scale};
  }
  stirBody(body,dt,water){if(body.nodes)this.stir(body.nodes,dt,water);}
  stir(points,dt,water){
    if(!water||!this.stirring)return;
    const blend=1-Math.exp(-3.5*dt);
    for(const p of points){
      const flow=this.currentAt(p.x,p.y,water);if(!flow.vx&&!flow.vy)continue;
      const vx=(p.x-p.px)/dt,vy=(p.y-p.py)/dt;
      p.px=p.x-(vx+(flow.vx-vx)*blend)*dt;p.py=p.y-(vy+(flow.vy-vy)*blend)*dt;
    }
  }
}

export function drawStirBar(ctx,x,y,angle=0,power=1,alpha=1){
  const radius=rotorRadius(power),halfHeight=radius*.28;
  ctx.save();ctx.globalAlpha*=alpha;ctx.translate(x,y);ctx.rotate(angle);ctx.shadowColor='#3f646636';ctx.shadowBlur=3;ctx.shadowOffsetY=2;
  const fill=ctx.createLinearGradient(0,-halfHeight,0,halfHeight);fill.addColorStop(0,'#ffffff');fill.addColorStop(.4,'#fbfbf7');fill.addColorStop(1,'#d6d9d0');
  ctx.fillStyle=fill;ctx.strokeStyle='#b7beb2';ctx.lineWidth=.7;ctx.beginPath();ctx.roundRect(-radius,-halfHeight,radius*2,halfHeight*2,halfHeight);ctx.fill();ctx.stroke();
  ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.strokeStyle='#ffffffc9';ctx.beginPath();ctx.moveTo(-radius*.6,-halfHeight*.5);ctx.lineTo(radius*.6,-halfHeight*.5);ctx.stroke();ctx.restore();
}

export function drawLabRotors(ctx,system,reduced=false){
  for(const r of system.displayItems??system.items){
    const radius=rotorRadius(r.power);
    ctx.save();ctx.globalAlpha=r.alpha;ctx.translate(r.x,r.y);
    ctx.strokeStyle='#efffff70';ctx.lineWidth=1;
    // A visible current trail makes automatic stirring legible even before acid.
    if(!reduced&&r===system.active&&system.stirring)for(let i=0;i<3;i++){
      ctx.beginPath();ctx.ellipse(0,0,radius+12+i*8,(radius+12+i*8)*.56,r.angle*.35,r.angle+i*1.8,r.angle+i*1.8+1.4);ctx.stroke();
    }
    drawStirBar(ctx,0,0,reduced?0:r.angle,r.power);
    ctx.fillStyle='#526f62';ctx.font='700 8px "DM Sans",sans-serif';ctx.textAlign='center';ctx.fillText(`${r.power}×`,0,radius+13);ctx.restore();
  }
}
