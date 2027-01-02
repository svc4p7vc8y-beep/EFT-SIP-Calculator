import {fire,smoke,noise} from './atmosphere.js';
import {actor} from './retriever.js';
import {facade} from './entry.js';
import {X,Y,Z,cl,mix,sm,path,basis,span,depth,mapped,drops,flank,project} from './stage.js';
const {sin,cos,PI,exp,abs}=Math;
function surface(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
// Keep only the most recent image per effect. A slow worker must never
// build up a queue of old animation frames or hold up a camera step.
function atmosphere(signal){
 let worker;
 const channels={};
 function stop(){worker?.terminate();worker=null}
 try{
   worker=new Worker(new URL('./atmosphere.worker.js',import.meta.url),{type:'module'});
   worker.onerror=e=>{e.preventDefault();stop()};
   worker.onmessageerror=stop;
   worker.onmessage=({data:{kind,pixels}})=>{
     const channel=channels[kind];
     channel.pending=false;
     channel.image=pixels;
   };
   signal.addEventListener('abort',stop,{once:true});
 }catch{stop()}
 function stream(kind,draw,w,h,fps){
   const canvas=surface(w,h),ctx=canvas.getContext('2d');
   const channel=channels[kind]={image:null,pending:false};
   let last=-1;
   return time=>{
     const tick=Math.floor(time*fps);
     if(worker&&channel.image){
       ctx.putImageData(channel.image,0,0);
       channel.image=null;
     }
     if(last===tick)return canvas;
     // Draw the first still immediately. The same generator also handles
     // blocked workers, file previews and browsers without module workers.
     if(!worker||last<0){
       ctx.putImageData(draw(time),0,0);
     }else if(!channel.pending){
       worker.postMessage({kind,time});channel.pending=true;
     }
     last=tick;
     return canvas;
   };
 }
 return {burn:stream('fire',fire(),155,170,29),steam:stream('smoke',smoke(),154,208,26)};
}
function radial(q,x,y,rx,ry,c,round=false){
 q.save();q.translate(x,y);q.scale(rx,ry);
 let g=q.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,c);g.addColorStop(1,'transparent');q.fillStyle=g;
 // A round fill avoids switching rectangular clips as a wide halo
 // leaves the viewport. The extra rim is beyond the transparent stop.
 if(round){q.beginPath();q.arc(0,0,1.005,0,2*PI);q.fill()}
 else q.fillRect(-1,-1,2,2);
 q.restore()
}
function polygon(q,pts){q.beginPath();for(let i=0;i<pts.length;i+=2)q.lineTo(pts[i],pts[i+1]);q.closePath()}
function fireplace(q,t,burn,showFlames){
 q.save();
 q.globalCompositeOperation='screen';
 let intensity=.81+.09*sin(t*5)+.04*cos(t*11)+.08*sin(t*7.2);
 q.globalAlpha*=intensity;
 radial(q,1516,633,212,220,'#ff791e48',true);radial(q,1433,789,259,78,'#ff8b244b',true);
 if(!showFlames){q.restore();return}
 q.save();polygon(q,[1525,526,1604,538,1604,694,1525,671]);q.clip();
 q.drawImage(burn(t),1454,515,155,166);
 radial(q,1569,641,60,85,'#ff7514a3');
 for(let i=0;i<10;i++){let a=(i*.382+t*(.72+.028*i))%1;radial(q,1538+(i*37%53)+sin(a*9+i)*5,663-a*120,1.3,3,'rgba(255,202,78,'+sin(PI*a)+')')}
 q.restore();q.save();polygon(q,[1461,526,1503,530,1504,665,1461,653]);q.clip();
 q.drawImage(burn(t),1451,527,114,138);radial(q,1493,624,47,67,'#ff861473');
 q.restore();q.restore()
}
function shadow(q){
 radial(q,-10,-28,243,66,'#291302e6');radial(q,-10,-31,201,36,'#0e0403f9');
 radial(q,-98,-42,102,24,'#130803fe');radial(q,-18,-8,48,11,'#110603ff');
 radial(q,86,-2,53,11,'#130600ff');radial(q,128,-24,59,15,'#170900ff');radial(q,28,-25,97,25,'#130600e9');
}
function suspensions(q,f){
 if(f.t>.866)return;
 if(f.sight.active){let [x,y,qw]=project(f.sight,382,154,2.73);q.save();q.fillStyle="#20100a";q.fillRect(x-2/qw,y-510/qw,4/qw,513/qw);q.restore()}
 for(const [u,v,end,diam] of drops){
  const distance=({622:1.36,1025:1.35,1045:1.52,1072:1.75})[u];
  const z=Z/distance;
  const [x,y]=mapped(f,u,end,z,distance);
  const sc=f.sight.active?1/project(f.sight,u,end,distance)[2]:f.L.at(z);
  if(sc<=0||y<Y-f.height/2||x<X-f.width/2-4||x>X+f.width/2+4)continue;
  let h=end-v;
  if(u===622&&f.t<.305){
   let occlude=-1e5;
   for(let theta=0;theta<=Math.PI;theta+=.045){
    let a=377+177*Math.cos(theta),b=231+78*Math.sin(theta);
    let [cx,cy]=mapped(f,a,b,depth(a,b),2.73);
    if(Math.abs(cx-x)<4.6*sc)occlude=Math.max(occlude,cy);
   }
   h=Math.min(h,Math.max(1,(y-occlude)/sc));
  }
  q.save();q.translate(x,y);q.scale(sc,sc);
  q.fillStyle='#1c100a';q.fillRect(-diam/2,-h,diam,h+2);
  q.fillStyle='#3b2113';q.fillRect(-2.33,-h,4.66,4);
  q.fillStyle='#643715';q.fillRect(-2,-4,4,5);
  q.fillStyle='#e8ad61ab';q.fillRect(.23,-h*.95,.47,h*.95);
  q.restore()
 }
}
// Anchors on the same planes as the brass tray, coffee table and hearth.
const wicks=[
 [523+(128.25-68)*67/146,466+(559-510)*80/195,1.742,12.7,3.65,.41,54],
 [523+(159.1-68)*67/146,466+(545-510)*80/195,1.742,12.2,3.36,2.45,59],
 [515.4,707.2,2.475,10.7,4.11,4.84,29],
 [1639.0,765.3,flank(1639),12,4.4,6.13,33]
];
function candlelight(q,f,t){
 if(f.t>.69)return;
 for(let i=0;i<wicks.length;i++){
   const [u,v,d,h,w,phase,drop]=wicks[i];
   if(!f.sight.active&&f.L.travel*d>=Z-.02)continue;
   const [x,y]=mapped(f,u,v,Z/d,d);
   const k=f.sight.active?1/project(f.sight,u,v,d)[2]:f.L.at(Z/d);
   if(x<X-f.width*.5-k*42||x>X+f.width*.5+k*42||y>Y+f.height*.5+k*44||y<Y-f.height*.5-k*95)continue;
   const air=sin(t*2.6)+.66*sin(t*3.94-.8);
   const l=t+phase,drift=noise(8*l,phase+19);
   const pulse=.56*sin(l*6.73)+.41*sin(12.3*l+.82)+.51*sin(4.1*l-2.1)+.73*drift;
   const b=.79+.14*pulse+.076*sin(t*2.6);
   const gust=(.108*air+.14*sin(l*5.56)+.085*cos(l*9.24)+.12*drift)*(i<2?1:.58);
   q.save();q.translate(x,y);q.scale(k,k);
   function glow(x,y,rx,ry,power){
     q.save();q.translate(x,y);q.scale(rx,ry);q.globalCompositeOperation='screen';
     q.globalAlpha=cl(power);
     const c=q.createRadialGradient(0,0,0,0,0,1);
     c.addColorStop(0,'#ffcf7e');c.addColorStop(.2,'#fd862c9f');
     c.addColorStop(.6,'#f45b1143');c.addColorStop(1,'#f44b0900');
     q.fillStyle=c;q.fillRect(-1,-1,2,2);q.restore()
   }
   if(i>=2){
     // The ribbed glass keeps a warm core close to the wick.
     const g=q.createRadialGradient(0,-4,1,0,-4,8);
     g.addColorStop(0,'#fa913b');g.addColorStop(.49,'#fa9b47eb');g.addColorStop(1,'#f6923d00');
     q.fillStyle=g;q.fillRect(-8,-12,16,17);
     glow(gust*4,-12,3,3,.47*b);glow(.9,9,13,20,.24*b)
   }
   glow(gust*h*.4,-h*.47,h*2.66,h*2.97,.54*b);
   glow(0,-h*.27,w*2.2,w*2.82,.8*b);
   glow(gust*5,drop,18,4,.38*b*b);
   if(i<2)glow(0,4,4.1,16,.38*b);
   q.fillStyle='#4d2b18';q.fillRect(-.47,-1.9,.94,3.4);
   // The base stays fixed to the wick while the tip catches the draught.
   const height=h*(1+.155*pulse+.043*sin(15.01*l)),tip=gust*height;
   const radius=w*(.5+.044*sin(10.31*l+.47));
   q.beginPath();q.moveTo(0,.08);
   q.bezierCurveTo(-radius*1.46,-height*.09,-radius+.28*tip,-height*.54,tip,-height);
   q.bezierCurveTo(.45*tip+radius,-height*.6,1.52*radius,-height*.192,0,.08);
   const c=q.createLinearGradient(0,0,0,-height);
   c.addColorStop(0,'#9a8bd3ba');c.addColorStop(.145,'#ffe996');
   c.addColorStop(.46,'#fffdec');c.addColorStop(.8,'#ffe4a0');c.addColorStop(1,'#ff9e47a8');
   q.fillStyle=c;q.fill();
   glow(.21*tip,-.38*height,w*.72,w*1.14,b);
   q.restore()
 }
}
export function effects(canvas,images,jamb,signal){
 const shell=facade(jamb,images);
 const q=canvas.getContext('2d'),{burn,steam}=atmosphere(signal),dog=actor(images.gold);
 return function(f,clock){
 const {t,L,cup}=f;
 let a=canvas.width/f.width,b=canvas.height/f.height;
 q.resetTransform();q.clearRect(0,0,canvas.width,canvas.height);q.setTransform(a,0,0,b,canvas.width*.5-X*a,canvas.height*.5-Y*b);
 candlelight(q,f,clock);
 suspensions(q,f);
 if(t<.538){
 const k=L.at(Z/f.contact);
 const wall=basis(f,1533,609,Z/flank(1533),flank);
 const extent=270*(Math.abs(wall[0])+Math.abs(wall[2]));
 if(Math.abs(wall[4]-X)<f.width/2+extent){
   // The ambient glow reaches well past the two windows. Once both
   // panes are outside the picture, skip their clips and texture uploads.
   const showFlames=Math.abs(wall[4]-X)<f.width/2+76*Math.abs(wall[0])+88*Math.abs(wall[2]);
   q.save();q.transform(...wall);q.translate(-1533,-609);fireplace(q,clock,burn,showFlames);q.restore();
 }
 const pet=.637*(f.sight.active?1/project(f.sight,1273,822,f.contact)[2]:k);
 q.save();q.translate(...f.dog);q.scale(pet,pet);shadow(q);dog(q,t,clock,f.portrait);q.restore();
 }
 if(t>.17&&t<.972){
 let [u,v,r]=cup;if(r>.058&&Math.abs(u-X)<f.width/2+77*r&&v-208*r<=Y+f.height/2&&v>Y-f.height/2){
 q.save();q.globalAlpha=.74*sm(.058,.096,r)*(1-sm(.927,.972,t));q.globalCompositeOperation='screen';q.drawImage(steam(clock),u-77*r,v-208*r,154*r,208*r);q.restore()
 }}
 shell(f)
 }
}
