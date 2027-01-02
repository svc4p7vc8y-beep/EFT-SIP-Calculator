import {actor} from './retriever.js';
import {facade} from './entry.js';
import {X,Y,Z,cl,mix,sm,path,basis,span,depth,mapped,drops,flank,project} from './stage.js';
const {sin,cos,PI,exp,abs}=Math;
function surface(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function noiseField(){
 const map=new Float32Array(65536);let seed=43;
 for(let i=0;i<map.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;map[i]=seed/4294967295-.5}
 return function(x,y){
 let u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;a=a*a*(3-2*a);b=b*b*(3-2*b);
 let j=(v*256+u)&65535;
 return mix(mix(map[j],map[(j+1)&65535],a),mix(map[(j+256)&65535],map[(j+257)&65535],a),b)
 }
}
const noise=noiseField();
function fire(){
 const c=surface(155,170),p=c.getContext('2d'),f=p.createImageData(155,170);
 const center=new Float64Array(8),height=new Float64Array(8),width=new Float64Array(8);
 let last=-1;
 return function(t){
 if(last===Math.floor(t*29))return c;last=Math.floor(t*29);
 // The flame envelope depends on the clock, not the sampled pixel.
 for(let m=0;m<8;m++){
   center[m]=9+m*19.4+6*sin(m*2.5+t*3.2);
   height[m]=.44+.19*sin(t*4.1+m*7.2)+.12*cos(t*6.73+m*.757);
   width[m]=12+5*sin(m+2*t);
 }
 const flicker=.026*sin(7*t);
 for(let j=0;j<170;j++){
 let v=(169-j)/169;
 let drift=12*sin(v*5-t*3)+4*cos(v*11-t*4.7);
 for(let i=0;i<155;i++){
 let b=(j*155+i)*4;
 let x=(i+drift*v)/27,y=j/42+t*4.15;
 let n=noise(x,y),r=noise(x*2+n,y*1.47),n2=noise(x*4+n*3,y*3.03);
 let z=i+(.36+v)*(30*n+13*r+11*n2+drift);
 let d=0;
 for(let m=0;m<8;m++){
   let rad=(z-center[m])/width[m];
   d=Math.max(d,height[m]-.42*rad*rad);
 }
 let flame=d*.79-v+.52*n+.25*r+.149*n2+flicker+.1;
 let g=cl(flame*1.48+.10),a=sm(-.087,.092,flame)*sm(0,.09,v)*sm(.96,.81,v);
 f.data[b]=255;f.data[b+1]=50+197*sm(.02,.77,g);f.data[b+2]=4+157*sm(.34,1,g);f.data[b+3]=a*232;
 }}
 p.putImageData(f,0,0);return c}
}
function smoke(){
 const offset=new Float64Array(3),spread=new Float64Array(3);
 const c=surface(154,208),p=c.getContext('2d'),f=p.createImageData(154,208);let last=-1;
 return function(t){
 if(last===Math.floor(t*26))return c;last=Math.floor(t*26);
 for(let j=0;j<208;j++){
 let h=(207-j)/207,u=sm(0,.068,h)*sm(1,.45,h);
 let d=16*sin(7*h-t*1.67)+9*sin(t*.89+14*h)+16*sin(t*.69);
 // These steam currents are constant along each row.
 for(let k=-1;k<2;k++){
   offset[k+1]=12*sin(9*h-1.92*t+k*4)*(.24+h)+k*(11+6*cos(11*h-t+k));
   spread[k+1]=4+10*h+1.7*cos(9*h-t+k*3);
 }
 const falloff=sm(0,.49,h);
 for(let i=0;i<154;i++){
 let b=(j*154+i)*4,px=i-77;
 let n=noise(i/48,j/68+t*.98),n2=noise(i/16+n,j/21+t*2.45);
 let x=px+(29*n+10*n2+d)*falloff;
 let density=0;
 for(let k=0;k<3;k++){
   const r=(x+offset[k])/spread[k];density+=1/(1+r*r);
 }
 f.data[b]=243;f.data[b+1]=237;f.data[b+2]=227;
 f.data[b+3]=u*density*(60+43*n+21*n2);
 }}
 p.putImageData(f,0,0);return c}
}
function radial(q,x,y,rx,ry,c){
 q.save();q.translate(x,y);q.scale(rx,ry);
 let g=q.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,c);g.addColorStop(1,'transparent');q.fillStyle=g;q.fillRect(-1,-1,2,2);q.restore()
}
function polygon(q,pts){q.beginPath();for(let i=0;i<pts.length;i+=2)q.lineTo(pts[i],pts[i+1]);q.closePath()}
function fireplace(q,t,burn){
 q.save();
 q.globalCompositeOperation='screen';
 let intensity=.81+.09*sin(t*5)+.04*cos(t*11)+.08*sin(t*7.2);
 q.globalAlpha*=intensity;
 radial(q,1516,633,212,220,'#ff791e48');radial(q,1433,789,259,78,'#ff8b244b');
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
export function effects(canvas,images,jamb){
 const shell=facade(jamb,images);
 const q=canvas.getContext('2d'),burn=fire(),steam=smoke(),dog=actor(images.gold);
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
   q.save();q.transform(...wall);q.translate(-1533,-609);fireplace(q,clock,burn);q.restore();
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
