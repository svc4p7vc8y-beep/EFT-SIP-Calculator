import {writeStudy,screen,cup} from './joinery.js';
import {frontSet,frontGPU,front2D} from './optics.js';
export const W=1672,H=941,X=W/2,Y=H/2;
export const mix=(a,b,v)=>a+(b-a)*v,cl=(v,l=0,h=1)=>Math.max(l,Math.min(h,v));
export const sm=(a,b,x)=>{let f=cl((x-a)/(b-a));return f*f*(3-2*f)};
export function path(keys,t){
 let k=1;while(t>keys[k][0]&&k<keys.length-1)k++;
 const a=keys[k-1],b=keys[k],c=keys[Math.min(keys.length-1,k+1)],d=keys[Math.max(k-2,0)],dt=b[0]-a[0],u=cl((t-a[0])/dt);
 return a.slice(1).map((v,m)=>{
 let i=m+1,vel=(l,h)=>{let r=(keys[h][i]-keys[l][i])/(keys[h][0]-keys[l][0]);return r};
 let slope=(j)=>{if(j===0)return vel(0,1);if(j===keys.length-1)return vel(j-1,j);let x=vel(j-1,j),y=vel(j,j+1);return x*y>0?2*x*y/(x+y):0};
 return mix(v,b[i],u*u*(3-2*u))+dt*u*(1-u)*((1-u)*slope(k-1)-u*slope(k))
 })
}
// One track in one set. The focus target is the centre of the display at the rear wall.
export const Z=12.54,Ds=.241*screen.scale,screenWidth=722.8*Ds;
export const My=352+.241*screen.y;
const nearTrack=[
 [0,.5,-1.12,0,-94],[.049,.698,-.89,0,-123],[.105,.954,-.64,0,-139],[.157,1.043,-.48,0,-55],[.19,1.054,-.33,0,-21],[.25,1.071,0,-14,-14],
 [.285,1.127,.24,-57,-42],[.321,1.252,.517,-161,-92],[.365,1.64,1.104,-420,-235],
 [.406,1.997,1.577,-704,-389],[.436,2.153,1.763,-786,-442],[.455,2.292,1.887,-729,-395],
 [.478,2.504,2.031,-481,-267],[.506,2.829,2.215,-142,-89],[.548,3.444,2.221,-22,-33]];
const travel=[
 [.506,1.435,2.209,-142,-89],[.548,1.74,2.221,-22,-33],[.589,2.082,3.144,36,-39],
 [.642,2.68,4.675,76,-47],[.697,3.61,6.14,5,-20],[.742,4.81,7.81,1,-17],
 [.788,6.51,8.81,12,-20],[.843,9.12,9.69,42,-39],[.884,11.72,10.06,24,-22],
 [.93,15.58,10.55,4,-4],[.975,20.68,11.075,0,0],[1,W/screenWidth*1.004,11.31,0,0]];
const focusTrack=travel.map(([t,z,,x,y])=>[t,z,x,y]);
const rearTrack=[
 [.19,1.054],[.25,1.071],[.285,1.091],[.32,1.121],[.37,1.175],[.421,1.237],
 [.465,1.307],[.506,1.435],...travel.slice(1).map(a=>a.slice(0,2))
];
const approach=[[0,1,368,37.5],[.049,1.373,262,29],[.105,2.07,110,16],[.157,2.84,21,3],[.198,3.72,0,0],[.236,5.26,0,0],[.268,8.74,0,0],[.306,16.3,0,0],[.351,32.5,0,0],[.38,42,0,0]];
// Surveyed anchors in the 1672px facade plate. The approach starts off the
// left corner of the house. Travel to the door progressively squares the camera.
// One pinhole camera for the room. Photo coordinates represent directions
// from the reference eye. Every physical face has an affine reciprocal depth.
export const eye=455, wall=219, sill=570, apex=281;
export const ground=(u,v)=>(v-eye)/(sill-eye);
export const rafters=(u,v)=>(eye+.493*Math.abs(u-X)-v)/(eye-apex);
export const flank=(u,v)=>Math.abs(u-X)/wall;
export const span=(u,v)=>Math.max(1,ground(u,v),flank(u,v),rafters(u,v));
export function sightline(t,gate,L,r){
 const g=gate.g;
 const blend=sm(.149,.25,t);
 const J=path([[0,993],[.034,702],[.07,439],[.102,275],[.145,114],[.197,24],[.25,0]],t)[0];
 const pivot=gate.x+11*g;
 const F=.949+.059*(1-sm(.126,.234,t));
 const scale=407*g/(sill-apex);
 const zf=.24;
 const vanish=gate.y+20-36*sm(0,.222,t);
 const lift=(gate.y+109*g-vanish)/scale-(sill-eye);
 return {ox:mix(pivot,L.x,blend),oy:mix(vanish,L.y+(eye-470)*r,blend),
   f:mix(F,1/r,blend),D:mix(1/scale-F*zf,0,sm(.073,.169,t)),
   T:(.000722-gate.turn)/g*(1-sm(.045,.165,t)),h:lift*(1-sm(.091,.236,t)),
   j:J,jf:J*zf,active:t<.25}
}
export function project(s,x,y,d){
 const q=s.f+s.D*d+s.T*(x-X);
 return [s.ox+(x-X-s.j+s.jf*d)/q,s.oy+(y-eye+s.h*d)/q,q]
}
export function mapped(f,u,v,z,d=span(u,v)){
 if(!f.sight.active)return f.L.point(u,v,z);
 const [x,y]=project(f.sight,u,v,d);
 return [x,y]
}
export function basis(frame,u,v,z,plane){
 let at=(x,y)=>mapped(frame,x,y,z*plane(u,v)/plane(x,y),plane(x,y));
 let [x,y]=at(u,v),[ax,ay]=at(u+1,v),[bx,by]=at(u,v+1);
 return [ax-x,ay-y,bx-x,by-y,x,y]
}
export function stage(t,w,h,flat=false){
 const scale=Math.max(w/W,h/H),width=w/scale,height=h/scale,portrait=cl((1.51-w/h)/.998);
 const [g,dx,dy]=path(approach,t);
 let [r,m,px,py]=path(nearTrack,t);
 // The rear glazing, the desk and the display all use this one continuous optical axis.
 // Camera translation is solved from the near and far magnifications, never from a cut.
 const [,ax,ay]=path(focusTrack,t);
 let far=t<.25?r*(1-m/3.8)/(1-m/Z):path(rearTrack,t)[0];
 // Hold a wider view in portrait so that both ends of the desk enter
 // the shot before the camera moves past the lamp towards the screen.
 const narrow=sm(.56,1,portrait);
 if(t>.506&&t<.788){
   const vertical=path([[.465,1.307],[.506,1.435],[.548,1.65],[.589,1.812],
     [.642,1.986],[.673,2.164],[.708,2.59],[.742,3.86],[.788,6.51],[.843,9.12]],t)[0];
   far=mix(far,vertical,narrow);
 }
 const trans=sm(.504,.548,t);
 px=mix(px,ax,trans);py=mix(py,ay-(My-470)*far,trans);
 const dogZ=Z/ground(1273,822);
 // Limit travel only after the foreground is completely outside the composition.
 if(t>=.25){
   let walk=(r-far)/Math.max(.01,r/dogZ-far/Z);
   m=mix(walk,2.51,sm(.492,.556,t))+.96*sm(.545,.753,t);
 }
 let f=far*(1-m/Z);
 const close=t<.25?r:f*dogZ/(dogZ-m),nearScale=close;
 const x=X+dx+px,y=Y+dy+py;
 let small=cl((W-width)/(W-420));
 // Keep the meeting stile centred as the two panels separate. Begin the
 // pan towards the dog only once there is room to see through the opening.
 let follow=sm(.171,.28,t)*(1-sm(.417,.504,t));
 let shift=small*(dx*.985*(1-sm(.16,.204,t))+(px+nearScale*(469+77*sm(.202,.286,t)*(1-sm(.309,.392,t))))*follow);
 shift-=sm(.69,1,portrait)*75*sm(.229,.286,t)*(1-sm(.324,.393,t));
 shift-=portrait*106*sm(.449,.48,t)*(1-sm(.48,.523,t));
 shift+=portrait*(67*sm(.549,.606,t)*(1-sm(.606,.705,t))-138*sm(.724,.836,t)*(1-sm(.836,.957,t)));
 shift=mix(shift,dx+px,narrow*sm(.554,.63,t)*(1-sm(.678,.745,t)));
 const sw=screenWidth*far;
 // A short glance at the mug, then a continuous push into the display.
 let offset=cl((1.34-w/h)/.59)*.144*sm(.846,1,t);
 shift+=sw*offset;

 let L={x:x-shift,y,zoom:f,travel:m,at(d){return f*d/(d-m)},point(u,v,d){let k=this.at(d);return [this.x+(u-X)*k,this.y+(v-470)*k]}};
 let k=far,mon=[L.x,y+(My-470)*k,k*screenWidth];
 let gate={g,x:X+dx-shift+px,y:Y+dy,open:sm(.145,.265,t)};
 // Reproject the facade on its own plane. Keep the full river plate
 // covering the viewport while the view turns towards the jambs.
 let d=Math.max(1,gate.x+11*g-X+width/2),rise=gate.y+77*g-Y+height/2;
 let roomLeft=g/d-1/1215,roomTop=g/d*(1-rise/(585*g)),roomBottom=g/d*(1-(height-rise)/(356*g));
 gate.turn=Math.max(0,Math.min(.00033*sm(.008,.154,t),roomLeft*.973,roomTop*.973,roomBottom*.973));
 const sight=sightline(t,gate,L,close);
 const frame={t,L,gate,mon,scale,width,height,portrait,nearScale,far,offset,sight};
 const [mx,my]=mapped(frame,836,My,Z,1);
 frame.mon=[mx,my,mapped(frame,836+screenWidth,My,Z,1)[0]-mx];
 let factor=frame.mon[2]/722.8;
 const steam=mapped(frame,X+(cup.x-X)*.241,352+cup.y*.241,Z,1);
 frame.cup=[...steam,factor*cup.scale/screen.scale];
 frame.contact=ground(1273,822);
 frame.dog=mapped(frame,1273,822,dogZ,frame.contact);
 return frame
}
// The cabinet, desk and distant window are part of the set from the first frame.
// Texture coordinates and occlusion contours never depend on scroll position.
function plaster(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
function poly(q,pts){q.beginPath();for(let i=0;i<pts.length;i+=2)q.lineTo(pts[i],pts[i+1]);q.closePath()}
// Plumb drops hang in the room independently of the roof trusses.
export const drops=[[622,231,359,1.6],[1025,190,379,1.7],[1045,158,371,1.8],[1072,141,358,2.15]];
export function materials(img){
 let r=plaster(3344,1882);r.scale(2,2);r.drawImage(img.study,0,0);
 writeStudy(r,img);
 let front=plaster(W,H);front.drawImage(img.room,0,0);
 // Continue the local grain behind the suspension geometry.
 for(let [u,v,end] of drops){
  const left=u-4,w=9;
  for(let k=0;k<w;k++){
    let dx=k<4?-7:7,dy=Math.round((u<X?-.49:.49)*dx);
    front.drawImage(img.room,left+k+dx,v+dy,1,end-v,left+k,v,1,end-v);
  }
 }
 return {room:front.canvas,study:r.canvas}
}
export function depth(x,y){return Z/span(x,y)}
export function renderer(canvas,img){
 // The plates already use mipmaps and anisotropic texture filtering.
 // Avoid multisampling all the overlapping full-screen planes as well.
 const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true,depth:false,powerPreference:'low-power'});
 if(!gl)return basic(canvas,img);
 const show=frontGPU(gl,frontSet(materials(img),img));
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.DEPTH_TEST);gl.clearColor(.05,.033,.022,1);
 return {flat:false,draw(o){
   gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
   show(o)
 }}
}
export function basic(canvas,img){
 const c=canvas.getContext('2d',{alpha:false});
 const show=front2D(c,frontSet(materials(img),img));
 return {flat:true,draw(o){
   const sx=canvas.width/o.width,sy=canvas.height/o.height;
   c.setTransform(sx,0,0,sy,canvas.width*.5-X*sx,canvas.height*.5-Y*sy);
   show(o)
 }}
}