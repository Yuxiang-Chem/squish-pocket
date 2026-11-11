import {createVessel} from './vessel.js?v=115';

// The outer tumbler is decorative. Its suspended inner wall is the actual
// chamber, including all four toe lobes and the notches between them.
const left=[{x:57,y:111}];
function curve(b,c,d,count=14){
  const a=left.at(-1);
  for(let i=1;i<=count;i++){
    const t=i/count,u=1-t;
    left.push({x:u**3*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t**3*d.x,y:u**3*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t**3*d.y});
  }
}
curve({x:65,y:151},{x:98,y:191},{x:96,y:229});
curve({x:96,y:252},{x:58,y:263},{x:53,y:289});
curve({x:44,y:319},{x:66,y:339},{x:92,y:329});
curve({x:102,y:325},{x:103,y:326},{x:103,y:339},8);
curve({x:98,y:376},{x:118,y:393},{x:139,y:391});
curve({x:162,y:391},{x:169,y:373},{x:180,y:373},10);
const outline=[...left,...left.slice(0,-1).map(p=>({x:360-p.x,y:p.y})).reverse()];
const geometry=createVessel({outline,mouthEdges:[{a:outline[0],b:outline.at(-1)}],floor:392,fillLine:183,joinY:393,version:1});

function outerGlass(ctx){
  ctx.beginPath();ctx.moveTo(39,111);
  ctx.bezierCurveTo(29,177,28,289,43,350);
  ctx.bezierCurveTo(52,397,97,411,180,411);
  ctx.bezierCurveTo(263,411,308,397,317,350);
  ctx.bezierCurveTo(332,289,331,177,321,111);
}
function rim(ctx,y,rx,ry){ctx.beginPath();ctx.ellipse(180,y,rx,ry,0,0,Math.PI*2);}
function drawBottleBack(ctx){
  ctx.save();
  ctx.fillStyle='#7d8b801b';ctx.beginPath();ctx.ellipse(180,415,131,4,0,0,Math.PI*2);ctx.fill();
  outerGlass(ctx);ctx.closePath();
  const outer=ctx.createLinearGradient(30,0,330,0);
  outer.addColorStop(0,'#d4e8e64d');outer.addColorStop(.18,'#ffffff30');outer.addColorStop(.5,'#ffffff0a');outer.addColorStop(.84,'#ffffff30');outer.addColorStop(1,'#bad4d34d');
  ctx.fillStyle=outer;ctx.fill();ctx.strokeStyle='#92aaa370';ctx.lineWidth=3;ctx.stroke();
  const inner=ctx.createLinearGradient(60,170,295,370);
  inner.addColorStop(0,'#fff9fb55');inner.addColorStop(.5,'#f3dce42a');inner.addColorStop(1,'#e6c4d047');
  geometry.trace(ctx,true);ctx.fillStyle=inner;ctx.fill();
  for(const [color,width] of [['#b897a366',5],['#fffaffc9',2.5]]){
    geometry.trace(ctx);ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  ctx.restore();
}
function drawBottleFront(ctx){
  ctx.save();
  // Keep the contour visible over a filled cup, without covering the blobs.
  geometry.trace(ctx);ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=1.6;ctx.strokeStyle='#a47b8ba6';ctx.stroke();
  geometry.trace(ctx,true);ctx.clip();
  const shine=ctx.createLinearGradient(49,0,112,0);shine.addColorStop(0,'#ffffff60');shine.addColorStop(1,'#ffffff00');
  ctx.fillStyle=shine;ctx.fillRect(42,133,73,237);
  // Small translucent toe beans and one heart-like pad echo the reference.
  ctx.fillStyle='#d98ca05c';
  for(const [x,y,rx,ry,angle] of [[77,304,12,16,-.45],[132,365,14,17,-.12],[228,365,14,17,.12],[283,304,12,16,.45]]){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);ctx.fill();
  }
  ctx.beginPath();ctx.moveTo(180,319);
  ctx.bezierCurveTo(163,310,144,290,154,279);ctx.bezierCurveTo(163,269,174,276,180,282);
  ctx.bezierCurveTo(186,276,197,269,206,279);ctx.bezierCurveTo(216,290,197,310,180,319);ctx.fill();
  ctx.restore();ctx.save();
  outerGlass(ctx);ctx.lineWidth=1.5;ctx.strokeStyle='#a5bdb68c';ctx.stroke();
  ctx.strokeStyle='#ffffffc4';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();
  ctx.moveTo(45,156);ctx.bezierCurveTo(38,217,40,294,52,335);
  ctx.moveTo(309,178);ctx.bezierCurveTo(316,235,314,287,307,313);ctx.stroke();
  ctx.lineWidth=1.5;ctx.strokeStyle='#ffffffaa';ctx.beginPath();ctx.moveTo(78,389);ctx.bezierCurveTo(124,413,240,414,285,387);ctx.stroke();
  rim(ctx,111,141,13);ctx.fillStyle='#edf6f32e';ctx.fill();ctx.strokeStyle='#9db5ae9c';ctx.lineWidth=3;ctx.stroke();
  rim(ctx,110,123,9);ctx.strokeStyle='#c09fab8c';ctx.lineWidth=1.5;ctx.stroke();
  ctx.beginPath();ctx.ellipse(180,108,140,11,0,Math.PI,Math.PI*2);ctx.strokeStyle='#fffffff0';ctx.lineWidth=2;ctx.stroke();
  ctx.restore();
}
export const catPawCup=Object.freeze({...geometry,id:'cat-paw-cup',name:'Cat paw cup',rackSpread:72,drawBottleBack,drawBottleFront});
