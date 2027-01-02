import {sm,X,Y} from './stage.js';
const head=x=>395+.0509*(x-905);
const roof=x=>x<=1215?363-(x-905)*.481:214+(x-1215)*.842;
const floor=x=>619-(x-905)*.007;
function trace(q,pts,close=true){q.beginPath();for(let i=0;i<pts.length;i+=2)q.lineTo(pts[i],pts[i+1]);if(close)q.closePath()}
function opening(q){
 q.moveTo(905,363);q.lineTo(1215,212);q.lineTo(1427,391);q.lineTo(1427,616);q.lineTo(905,620);q.closePath()
}
function entry(q,images,f,bounds){
 const {gate:{x,y,g,open},t}=f;
 if(t>.38)return;
 // Cull only outside the inverse-projected viewport, including the
 // sealing strips and handles. The aperture grows beyond the camera.
 const [l,r,top,bottom]=bounds;
 const inside=l>916&&r<1416&&top>head(r)+12&&bottom<605;
 if(inside&&open===1&&l>1145&&r<1262)return;
 q.save();q.translate(x,y);q.scale(g,g);q.translate(-1204,-508);
 // The five-sided glazed facade sits behind the roof return, between the original jambs.
 if(!inside){
 q.save();q.beginPath();q.rect(-1,-1,1674,943);opening(q);q.clip('evenodd');
 q.drawImage(images.river,0,0);q.restore();
 q.save();q.beginPath();opening(q);q.clip();
 }
 function tint(p){
  q.save();trace(q,p);q.clip();
  const ext=1-sm(.09,.328,t);
  // Reflected view is continuous in space, also over the gable and fixed lights.
  let k=Math.max(.458/(1+(g-1)*.264),Math.min(.567,1.492/g));
  let ry=475+(y-Y)*.14/g;
  q.globalCompositeOperation='lighten';q.globalAlpha=.037+.024*ext;
  q.drawImage(images.reflect,1164-834*k+(x-X)*.051/g,ry-519*k,1672*k,941*k);
  q.globalCompositeOperation='source-over';q.globalAlpha=.38;
  let grad=q.createLinearGradient(0,388,0,620);
  grad.addColorStop(0,'#160c0800');grad.addColorStop(.11,'#22181105');grad.addColorStop(.9,'#20150c08');grad.addColorStop(1,'#130e0ab3');
  q.fillStyle=grad;q.fillRect(890,368,552,263);q.restore();
 }
 function pane(a,b){if(a>r||b<l)return;tint([a,head(a),b,head(b),b,floor(b),a,floor(a)])}
 const left=1131-94*open,right=1280+94*open;
 if(!inside)tint([904,362,1215,210,1429,390,1429,head(1429)+1,904,head(904)+1]);
 pane(902,1132);pane(1278,1430);pane(left,1204-94*open);pane(1204+94*open,right);
 if(!inside){
 // Reveal and glazing seal shadows
 q.lineJoin='miter';q.beginPath();opening(q);q.lineWidth=15;q.strokeStyle='#06060585';q.stroke();
 q.beginPath();opening(q);q.lineWidth=7;q.strokeStyle='#17110d';q.stroke();
 q.beginPath();opening(q);q.lineWidth=2.5;q.strokeStyle='#35251a';q.stroke();
 q.restore();
 }
 function profile(x0,y0,x1,y1,w,side=1){
  let dx=x1-x0,dy=y1-y0,dist=Math.hypot(dx,dy);
  q.save();q.translate(x0,y0);q.rotate(Math.atan2(dy,dx));q.scale(1,side);
  let g=q.createLinearGradient(0,-w/2,0,w/2);
  ['#090706','#231b15','#15120f','#0b0b0a','#1e1a16','#050404'].forEach((c,i)=>g.addColorStop([0,.08,.25,.77,.88,1][i],c));
  q.fillStyle='#08040180';q.fillRect(0,-w*.6,dist,w*1.37);
  q.fillStyle=g;q.fillRect(0,-w/2,dist,w);
  q.fillStyle='rgba(247,197,132,.22)';q.fillRect(0,-w*.398,dist,.27);q.restore();
 }
 function upright(a,y1,y2,w,side=1){if(a+w<l||a-w>r)return;profile(a,y1,a,y2,w,side)}
 if(!inside){
 profile(905,363,1215,213,4);profile(1215,213,1428,391,4);
 upright(905,364,618,4);upright(1427,391,617,5,-1);
 }
 for(let a of [1026,1131,1280])upright(a,roof(a),floor(a),8.3,a<1204?1:-1);
 if(!inside){
 profile(903,head(903),1429,head(1429),7.7);
 profile(906,618,1427,614.5,5.9);
 profile(1125,619,1287,618,1.4);
 }
 function pull(x,side){
  let y=515,grad=q.createLinearGradient(x-1.42,0,x+1.42,0);
  ['#27160d','#764822','#d0955b','#ffdd9e','#774323','#352113'].forEach((c,i)=>grad.addColorStop(i*.2,c));
  q.fillStyle='#040302b8';q.fillRect(x-1.2+1.6*side,y+.5,2.5,31);
  for(let b of [y+2,y+28]){
  q.fillStyle='#0f0a06';q.fillRect(x+(side===1?-6:0),b-1.7,6,3.4);
  q.fillStyle='#ac743b';q.fillRect(x+(side===1?-6:0),b-1.7,6,.72)}
  q.fillStyle=grad;q.beginPath();q.roundRect(x-1.3,y,2.6,31,.6);q.fill();
  q.fillStyle='#ffe1a1';q.fillRect(x-.9,y,1.8,.45)
 }
 for(const side of [-1,1]){
  let a=side<0?left:right,b=1204+side*(2+94*open),p=Math.min(a,b),j=Math.max(a,b);
  if(p>r+12||j<l-12)continue;
  upright(a,head(a)+2,floor(a)-2,5.2,side);
  upright(b,head(b)+2,floor(b)-2,4.5,-side);
  profile(p,head(p)+5,j,head(j)+5,3.3);
  profile(p,floor(p)-5,j,floor(j)-5,4.4);
  pull(b+side*6,side);
 }
 q.restore();
}
// The exterior stays on one planar homography. Nothing in the view
// through the opening is sampled or scaled by the glass.
export function facade(layer,images){
 const q=layer.getContext('2d');let last=null;
 layer.style.transformOrigin='0 0';
 return f=>{
  if(last===f)return;last=f;
  const hidden=f.t>=.38;
  if(layer.hidden!==hidden){
    layer.hidden=hidden;layer.style.display=hidden?'none':'block';
  }
  if(hidden)return;
  let {x,y,g,turn}=f.gate;
  const a=-turn/g,dx=x+11*g,dy=y+77*g;
  let left=X-f.width*.5,right=left+f.width,top=Y-f.height*.5,bottom=top+f.height;
  function un(p){return dx+(p-dx)/(1-a*(p-dx))}
  let l=un(left),r=un(right),m=1+a*(l-dx),n=1+a*(r-dx);
  let u=dy+Math.min((top-dy)*m,(top-dy)*n),v=dy+Math.max((bottom-dy)*m,(bottom-dy)*n);
  const width=(r-l)*f.scale,height=(v-u)*f.scale;
  const X0=(dx-l)*f.scale,Y0=(dy-u)*f.scale;
  // Match the same four corners using compositor transforms only.
  // Changing the canvas box on every camera step forces a new layout.
  const sxBox=width/(f.width*f.scale),syBox=height/(f.height*f.scale);
  layer.style.transform='translate3d('+((l-left)*f.scale+X0)+'px,'+((u-top)*f.scale+Y0)+'px,0) '+
    'matrix3d(1,0,0,'+a/f.scale+',0,1,0,0,0,0,1,0,0,0,0,1) '+
    'translate3d('+(-X0)+'px,'+(-Y0)+'px,0) scale('+sxBox+','+syBox+')';
  const sx=layer.width/(r-l),sy=layer.height/(v-u);
  q.resetTransform();q.clearRect(0,0,layer.width,layer.height);q.setTransform(sx,0,0,sy,-l*sx,-u*sy);
  entry(q,images,f,[1204+(l-x)/g,1204+(r-x)/g,508+(u-y)/g,508+(v-y)/g]);
 }
}