import {X,Y,W,H,sm,mix,cl} from './stage.js';
function sheet(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
function pencilCase(seed){return ()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}}
function paperGrain(){
 const q=sheet(208,208),im=q.createImageData(208,208),src=im.data,r=pencilCase(34481);
 for(let i=0;i<src.length;i+=4){
  let n=4.6*(r()+r()+r()-1.5)+(r()>.994?-13:0);
  src[i]=246+n;src[i+1]=243+n;src[i+2]=234+n;src[i+3]=255
 }
 q.putImageData(im,0,0);return q.canvas
}
// Architectural paths in the coordinates of the front elevation, in seconds.
// The pencil makes one long pass, a lighter return and occasional extensions.
function sketch(){
 let seed=pencilCase(12409),lines=[];
 function add(t,dt,a,w=1,op=.75,loose=.36){
  const path=new Path2D();
  let l=0;
  for(let j=2;j<a.length;j+=2){
   let x=a[j-2],y=a[j-1],u=a[j],v=a[j+1],length=Math.hypot(u-x,v-y);
   l+=length;if(j===2)path.moveTo(x,y);
   let n=Math.ceil(length/(7+seed()*9));
   for(let i=1;i<n;i++){
    const k=i/n, s=(seed()+seed()-1)*loose;
    path.lineTo(mix(x,u,k)+s,mix(y,v,k)+s*.91)
   }path.lineTo(u,v);
  }
  lines.push({t,dt,path,w,op,l:l+6});
 }
 function rule(t,dt,x,y,u,v,w=1.6,a=.87){
  let r=Math.hypot(x-u,y-v),dx=(u-x)/r,dy=(v-y)/r,z=10+seed()*25;
  add(t-.08,dt,[x-dx*z,y-dy*z,u+dx*z,v+dy*z],.75,a*.56,.36);
  add(t,dt,[x,y,u,v],w,a,.62);
  if(w>1.15)add(t+dt*.44,dt*.78,[u-1.15*dy,v+1.15*dx,x-1.08*dy,y+1.08*dx],.71,a*.7,.56)
 }
 // Survey and silhouette
 add(0,.76,[55,620,1600,618],.9,.4);
 add(.04,.48,[1215,91,1215,697],.7,.34);
 add(.15,.61,[869,259,869,662],.8,.36);
 add(.24,.53,[1519,296,1519,689],.72,.36);
 add(.26,.56,[183,460,1494,269],.72,.25);
 rule(.035,.42,868,346,1215,172,2.7);
 rule(.458,.33,1215,172,1527,387,2.6);
 rule(.38,.53,1215,172,498,354,1.94);
 rule(.83,.19,498,354,378,409,1.2);
 rule(.64,.55,869,346,146,443,2.12);
 rule(.66,.3,1521,387,1521,618,2.06);
 rule(.79,.31,868,346,868,622,1.56);
 rule(.82,.39,868,373,1215,205,1.75);
 rule(1.19,.27,1215,205,1522,405,1.89);
 rule(.99,.61,150,618,1536,618,1.96);
 add(.77,.44,[867,349,1216,181,1524,393],1.46,.85);
 add(1,.29,[1523,396,1651,434,1650,447,1522,444],1.54);
 add(1.17,.36,[146,443,148,461,379,446,866,376,869,347],1.65,.94);
 rule(1.27,.22,731,393,731,618,1.42);
 add(1.04,.34,[1316,239,1316,172,1314,172,1314,167,1321,164,1336,164,1340,172,1336,174,1336,253],1.73);
 for(let i=0;i<6;i++)add(1.36+i*.047,.12,[1315+i*3.7,179,1315+i*3.7,235+2.3*i],1.25,.35);
 // Standing seams, each joining an eave point to the same plane at the ridge.
 for(let i=0;i<=24;i++){
  const k=i/24,al=(Math.exp(1.32*k)-1)/(Math.exp(1.32)-1);
  const x=mix(386,866,al),y=mix(407,346,al);
  const bx=mix(499,1215,al),by=mix(354,172,al);
  add(1.1+i*.039,.21,[x,y,bx,by],1.1+al*.7,.85);
  add(1.17+i*.039,.19,[bx-4,by+2,x-3,y],.9,.54)
 }
 // Lintel, glazing and terrace posts
 rule(1.27,.25,905,363,1215,213,1.32);
 rule(1.54,.21,1215,213,1427,391,1.3);
 rule(1.4,.48,904,395,1428,421,2.17);
 for(let [j,x] of [905,1026,1131,1204,1280,1427].entries()){
  const y=x===1204?410:x<=1215?363-(x-905)*.481:214+(x-1215)*.842;
  rule(1.47+j*.084,.21,x,y,x,619-(x-905)*.007,2.02);
  add(1.6+j*.086,.17,[x+4,y,x+4,618],1.16,.79)
 }
 for(let i of [-1,1]){
  let x=1204+8*i;
  add(2.15,.28,[1204,518,x,518,x,545,1204,545],1.85,.85)
 }
 for(let [i,x] of [161,221,335,433,468,490,537,568,612,648,691].entries()){
   let y=461-(x-148)*.121+(x>490&&x!==648?14:0);
   add(1.09+i*.077,.22,[x,618,x,y,x+6,y-1,x+6,618],1.68,.8)
 }
 add(1.77,.34,[469,464,731,423,730,609,484,610],1.36);
 for(let i=0;i<16;i++){
   let x=734+i*8.3;add(1.99+.034*i,.17,[x,394-i*1.04,x,618],.94,.73)
 }
 for(let i=0;i<=10;i++)add(2.08+.031*i,.17,[1430+i*8.47,390+i*1.5,1430+i*8.47,618],1.1,.64);
 add(2.11,.36,[1524,452,1650,455,1650,598,1524,614,1524,452,1558,453,1558,557,1563,557,1563,466,1604,469,1604,562],1.3,.76);
 for(let i=0;i<4;i++){
   const y=620+i*21,x=913+i*52,right=1401+28*i;
   add(1.85+i*.12,.28,[x,y,right,y-3,right,y+8,x+9,y+11],1.73,.88);
   if(i>0)add(2.27+i*.07,.23,[x-19,y-2,right-49,y-5],1.28,.81)
 }
 // Seating, light fittings and interior joinery
 for(let [i,x] of [238,340,403,474,528,586].entries()){
   const y=615-3*seed();
   add(2.41+i*.073,.18,[x,y,x+5,y-36,x,y-55,x+31,y-57,x+38,y-29,x+66,y-27,x+67,y,x+64,y-21,x+11,y-20,x+6,y],1.1,.76);
 }
 add(2.57,.3,[434,607,440,556,648,554,648,562,445,564],1.36);
 add(2.31,.39,[730,614,728,574,789,574,783,614,731,614,753,610,754,513],1.6);
 for(let [i,x] of [943,990,1045].entries()){
   let y=450-5*i; add(2.1+i*.11,.21,[x,351-14*i,x,y-6,x-8,y-4,x-11,y,x-7,y+4,x,y+5,x+8,y+4,x+11,y,x+7,y-4,x,y-6],1.3,.74)
 }
 // Keep the counter, stools, firebox and sleeping retriever registered to the first view.
 add(2.38,.34,[910,523,1131,515,1127,579,1024,585,1024,521],1.35,.88);
 add(2.41,.35,[1031,480,1272,467,1273,554,1215,570,1137,570],1.15,.75);
 add(2.61,.28,[1315,484,1419,475,1418,569,1320,566,1315,484,1323,494,1412,487,1411,554,1327,554,1323,494],1.54,.88);
 add(2.76,.21,[1358,491,1359,554],1.92,.79);
 add(2.79,.27,[1218,575,1250,573,1265,556,1299,549,1316,555,1327,586,1316,594,1279,597,1246,587,1218,587,1218,575],1.12,.77,1.54);
 for(let i=0;i<2;i++){
   const x=951+i*44;
   add(2.54+i*.12,.21,[x-16,579,x-11,540,x+11,540,x+16,578,x+14,561,x-13,561],1.31,.81);
   add(2.62+i*.12,.18,[x-16,537,x,533,x+18,536,x+13,540,x-13,540,x-16,537],1.43,.76)
 }
 // Roof texture, shadows and the soffit. Pencil pressure varies by stroke.
 for(let i=0;i<148;i++){
   let k=seed(),j=seed()*.84,l=mix(385,866,k),h=mix(408,346,k);
   let x=mix(497,1215,k),y=mix(353,172,k);
   add(1.84+1.14*k+seed()*.21,.09,[mix(l,x,j),mix(h,y,j),mix(l,x,j+.15),mix(h,y,j+.15)],.62+seed(),.24+seed()*.19,.63);
 }
 for(let i=0;i<235;i++){
  let x=146+seed()*712,y=443-.132*(x-146);
  add(1.58+.72*(x/865),.11,[x,y,Math.max(x-17,146),y+18],1.46,.54,1.15)
 }
 for(let i=0;i<95;i++){
    const x=906+seed()*514,y=(x<1215?363-(x-905)*.481:214+(x-1215)*.842);
    add(2.07+seed()*.78,.13,[x,y+3,Math.min(1426,x+42),Math.min(394+(x-905)*.05,y+47)],.93,.44,.82)
 }
 for(let i=0;i<160;i++){
   let x=154+seed()*1324;add(2.31+seed()*.92,.12,[x,623-seed()*28,x+11,625],1.42,.48,.76)
 }

 // Graphite foreground. Break up the waterline into shorter, reflected strokes.
 for(const [cx,cy,size,t] of [[153,608,77,2.13],[761,581,113,2.43],[1578,637,122,2.71],[522,565,43,2.84]]){
  for(let j=0;j<49;j++){
    let k=seed()-.5,end=cx+k*size,top=cy-size*(.51+seed()*.64-Math.abs(k)*.55);
    let x=mix(cx,end,.48),y=mix(cy,top,.6);
    add(t+j*.011,.13,[cx+seed()*7,cy,x,y,end,top,end+seed()*12-6,top-9,x,y-2,x+seed()*24-12,y-9],.75+seed()*.88,.75,3.82)
  }
 }
 for(let i=0;i<142;i++){
  const x=91+seed()*1570,base=676+67*(1-Math.pow((x-1131)/1050,2)),h=13+seed()*55;
  if(x>979&&x<1430)continue;
  let verts=[x,base];
  for(let j=0;j<9;j++){verts.push(x+(seed()-.5)*h*1.02,base-seed()*h,x+seed()*10,base)}
  add(2.81+x*.00047,.17,verts,.87+seed()*.97,.43,2.85)
 }
 for(let i=0;i<34;i++){
  let x=90+seed()*1545,y=679+69*(1-Math.pow((x-1164)/1080,2)),z=12+seed()*37;
  add(2.86+i*.02,.19,[x-z,y,x-z*.51,y-z*.51,x+z*.14,y-z*.82,x+z*.71,y-z*.72,x+z,y-4,x-13,y],1.06,.6,2)
 }
 for(let i=0;i<183;i++){
  let x=122+seed()*1485,y=694+55*(1-Math.pow((x-1141)/1080,2))+seed()*74;
  add(3.04+seed()*.88,.15,[x-53*seed(),y,x+seed()*115,y+1.7],.6+seed()*.99,.49,1.31)
 }
 for(let [x,y] of [[848,675],[1476,674]]){
  add(2.96,.26,[x-8,y,x-8,y-88,x+8,y-88,x+8,y,x+4,y,x+4,y-63,x-8,y-64],1.78,.78);
 }
 lines.sort((a,b)=>a.t-b.t);
 return lines
}
function* tone(img){
 // Render the fine pencil marks on a separate translucent sheet. Density
 // follows architectural edges. Paper and geometry remain independent.
 const s=sheet(W,H);s.drawImage(img,0,0);
 const field=s.getImageData(0,0,W,H),d=field.data,r=pencilCase(8582);
 const wash=sheet(W,H),ink=wash.createImageData(W,H),a=ink.data;
 const edges=sheet(W,H),masking=edges.createImageData(W,H);
 let lum=new Float32Array(W*H);
 yield;
 for(let i=0;i<lum.length;i++)lum[i]=(d[4*i]*.35+d[4*i+1]*.5+d[4*i+2]*.15);
 for(let y=0;y<H;y++){
  if(y%12===0)yield;
  for(let x=0;x<W;x++){
  const i=y*W+x,j=i*4;
  const west=x<865,bank=682+61*(1-((x-1149)/1079)**2);
  const sky=x<148?600:x<380?443-.133*(x-148):x<495?408-.47*(x-380):x<1215?354-.253*(x-495):x<1525?172+.692*(x-1215):387+.325*(x-1525);
  let env=sm(0,130,x)*(1-sm(1570,1672,x))*sm(18,146,y)*(1-sm(796,893,y));
  let mask=sm(sky-9,sky+4,y);
  let surface=lum[i],e=x>=2&&x<W-2&&y>=2&&y<H-2?Math.abs(lum[i-2]-lum[i+2])+Math.abs(lum[i-W*2]-lum[i+W*2]):0;
  let edge=Math.min(185,1.89*e);
  let lit=1-sm(3,156,surface);
  let noise=(r()+r()-.93)*.78;
  let stripe=y>bank?y*1.74+x*.018:west?(x+y*.91)*1.38:(x-y*.83)*1.41;
  let shade=(.51+.34*Math.sin(stripe+noise)+.16*Math.sin(.43*stripe+noise))*(64+61*mask);
  let graph=lit*(.19+shade*.011+noise)*(.33+mask*.67);
  let forest=.43+.35*sm(80,296,y);
  let alpha=(edge*(.7+mask*.18)+graph*86)*(1-mask*(1-sm(.01,.95,r()))*.24);
  if(!mask)alpha*=forest;
  if(y>bank)alpha*=.75;
  if(x>906&&x<1426&&y>Math.max(363-.481*(x-905),214+.842*(x-1215))&&y<615)alpha=8+16*lit+.52*edge;
  // Tonal underpainting. Use the actual entrance render, including everything
  // behind the glass. Bright lamps take colour before shadows and the sky.
  const hue=.29+.53*sm(56,211,surface);
  const charcoal=27+.89*surface+(.38*shade-14+noise*15)*lit-.084*edge;
  a[j]=mix(charcoal+10,d[j],hue);
  a[j+1]=mix(charcoal+7,d[j+1],hue);
  a[j+2]=mix(charcoal+1,d[j+2],hue);
  a[j+3]=255;
  masking.data[j+3]=255*(1-env);
  d[j]=36;d[j+1]=38;d[j+2]=35;d[j+3]=Math.min(213,alpha)*env;
 }
 }
 s.putImageData(field,0,0);yield;
 wash.putImageData(ink,0,0);
 edges.putImageData(masking,0,0);
 return {shade:s.canvas,wash:wash.canvas,edges:edges.canvas}
}
function gilding(){
 let q=sheet(W,H);q.globalCompositeOperation="source-over";
 for(const [x,y,a,b,g] of [[1203,493,342,162,.22],[1286,526,155,90,.39],[510,528,336,129,.38],[873,579,243,104,.26],[1204,669,368,80,.38],[1202,776,334,63,.14],[278,752,131,62,.28]]){
  q.save();q.translate(x,y);q.scale(a,b);
  let c=q.createRadialGradient(0,0,0,0,0,1);c.addColorStop(0,'rgba(252,166,54,'+g+')');c.addColorStop(1,'rgba(255,191,100,0)');
  q.fillStyle=c;q.fillRect(-1,-1,2,2);q.restore()
 }
 return q.canvas
}
// One timeline in seconds. Only expose the live canvas at its final projection.
const STEP=1.21, LOCK=5.55, END=7.52;
function ease(a,b,t){
 const x=cl((t-a)/(b-a));return x*x*x*(10+x*(-15+6*x))
}
export function drawOpening(scene, onBypass){
 const box=scene.querySelector('#drawing'),q=box.querySelector('canvas').getContext('2d'),folio=scene.querySelector('#folio');
 const line=box.querySelector('#lead'),skip=box.querySelector('#pastSketch'),main=scene.querySelector('#walk');
 const strokes=sketch(),grain=q.createPattern(paperGrain(),'repeat');
 const quality=Math.min(devicePixelRatio*1.4,innerWidth<740?1.4:1.65),art=sheet(Math.round(W*quality),Math.round(H*quality));
 art.scale(quality,quality);art.lineCap='round';art.lineJoin='round';art.strokeStyle='#252823';
 let active=[],n=0,shade,gold,wash,edges,layers,toneAt=0,project=null,done=false,instant=false,wake,stamp=null,elapsed=0,task=0;
 let samples=0,slowFrames=0;
 const finished=new Promise(resolve=>wake=resolve);
 function stroke(c,s,f=1){
   c.globalAlpha=s.op;c.lineWidth=s.w;
   if(f<1)c.setLineDash([s.l*f,s.l+8]);
   c.stroke(s.path);
   if(f<1)c.setLineDash([])
 }
 function paint(t){
   let w=box.clientWidth,h=box.clientHeight,d=Math.min(w<740?1.6:2,devicePixelRatio,2600/w,2000/h);
   if(q.canvas.width!==Math.round(w*d)||q.canvas.height!==Math.round(h*d)){q.canvas.width=Math.round(w*d);q.canvas.height=Math.round(h*d)}
   q.resetTransform();q.globalAlpha=1;q.fillStyle=grain;
   if(wash&&t>4.06)q.clearRect(0,0,q.canvas.width,q.canvas.height);else q.fillRect(0,0,q.canvas.width,q.canvas.height);
   let ratio=w/h,small=cl((1.19-ratio)/.8);
   let start=Math.min(w/mix(1710,1310,small),h/1090);
   const travel=sm(3.64-.44*small,LOCK,t);
   const world=project?.();
   const finish=world?world.scale:start;
   const k=start*Math.pow(finish/start,travel);
   // Follow the same entrance throughout the push. Interpolating two
   // moving centres as well as scale makes portrait framing swing sideways.
   const u=finish===start?travel:(k-start)/(finish-start);
   const x=w*.5+mix(-(869+129*small)*start,-(world?X+1204-world.gate.x:869)*finish,u);
   const y=h*.5+mix(-456*start,-(world?Y+508-world.gate.y:Y)*finish,u);
   q.setTransform(d*k,0,0,d*k,x*d,y*d);
   const tick=t/STEP;
   while(n<strokes.length&&strokes[n].t<=tick)active.push(strokes[n++]);
   let j=0;
   for(let s of active){
     let f=cl((tick-s.t)/s.dt);
     if(f>=1)stroke(art,s);else{stroke(q,s,f*(1.48-.48*f));active[j++]=s}
   }active.length=j;
   // From graphite to low-saturation washes, then to the very same scene.
   // Both canvases remain still throughout the colour change. A single
   // continuous dissolve avoids the old expanding circle and double fade.
   if(wash&&t>4.06){
     q.globalAlpha=sm(4.06,6.67,t);
     q.drawImage(wash,0,0);
     if(t<6.54){
       q.globalCompositeOperation='destination-out';q.globalAlpha=1-sm(LOCK,6.54,t);q.drawImage(edges,0,0)
     }
     q.save();q.globalAlpha=1;q.resetTransform();q.globalCompositeOperation='destination-over';
     q.fillRect(0,0,q.canvas.width,q.canvas.height);q.restore();q.globalCompositeOperation='source-over';
   }
   if(shade&&tick>1.72&&t<6.67){
     q.globalAlpha=.76*sm(Math.max(2.08,toneAt),4.68,t)*(1-sm(5.01,6.67,t));
     q.drawImage(shade,0,0)
   }
   if(t<6.55){
     q.globalAlpha=1-sm(4.9,6.55,t);
     q.drawImage(art.canvas,0,0,W,H);
   }
   if(gold&&t>4.03&&t<6.54){
     q.globalAlpha=.85*sm(4.03,5.41,t)*(1-sm(5.38,6.54,t));q.drawImage(gold,0,0)
   }
   line.style.transform='scaleX('+cl(t/5.18)+')';
   folio.style.opacity=1-sm(4.36,5.37,t);
   box.style.backgroundColor='transparent';
   box.style.opacity=1-(sm(LOCK,7.43,t));
   main.style.setProperty('--arrive',ease(6.09,END,t));
 }
 function close(){
   if(done||!project)return;
   done=true;cancelAnimationFrame(task);
   removeEventListener('keydown',lockKeys,true);
   removeEventListener('wheel',block,true);
   removeEventListener('touchmove',block,true);
   removeEventListener('scroll',toTop,true);
   document.removeEventListener('visibilitychange',resume);
   root.classList.remove('eft-walk-intro','eft-walk-gutter');
   box.remove();main.inert=false;

   layers=edges=wash=shade=gold=null;art.canvas.width=1;main.style.removeProperty('--arrive');
   wake()
 }
 function loop(ms){
   task=0;if(done||document.hidden)return;
   if(instant&&project)return close();
   let dt=stamp===null?0:Math.max(0,(ms-stamp)/1000);
   stamp=ms;
   if(project&&dt>0&&dt<.5){samples++;if(dt>.05)slowFrames++}
   // Spread the expensive line shading across frames so it cannot
   // interrupt a pencil stroke on a slower phone.
   if(layers){
     const deadline=performance.now()+3.1;
     do{
       const step=layers.next();
       if(step.done){
         layers=null;shade=step.value.shade;wash=step.value.wash;edges=step.value.edges;toneAt=elapsed;
         gold=gilding();break
       }
     }while(performance.now()<deadline)
   }
   // Use elapsed foreground time. At low frame rates a fixed step cap
   // holds the scroll lock for several times the actual sketch duration.
   // resume() resets the stamp so a hidden tab never advances the drawing.
   elapsed=Math.min(project&&wash?END:3.18,elapsed+dt);
   if(elapsed>=END)return close();
   paint(elapsed);
   task=requestAnimationFrame(loop)
 }
 function resume(){stamp=null;if(!document.hidden&&!task&&!done)task=requestAnimationFrame(loop)}
 function block(e){if(!done&&!e.ctrlKey&&(!e.touches||e.touches.length<2))e.preventDefault()}
 function toTop(){if(!done&&scrollY>2)onBypass()}
 function skipIntro(){if(!project)return onBypass();instant=true;close()}
 function lockKeys(e){
  if(e.key==='Escape')skipIntro();
  if(!e.altKey&&!e.metaKey&&!e.ctrlKey&&['ArrowDown','ArrowUp','PageDown','PageUp','End','Home',' '].includes(e.key)&&!(e.key===' '&&e.target===skip))e.preventDefault()
 }
 const root=document.documentElement;
 if(innerWidth>root.clientWidth)root.classList.add('eft-walk-gutter');
 root.classList.add('eft-walk-intro');
 addEventListener('wheel',block,{passive:false,capture:true});
 addEventListener('touchmove',block,{passive:false,capture:true});
 addEventListener('scroll',toTop,true);
 addEventListener('keydown',lockKeys,true);
 document.addEventListener('visibilitychange',resume);
 skip.onclick=skipIntro;
 paint(.025);resume();
 return {finished,get slow(){return samples>=8&&slowFrames>samples*.4},ready(frame,img){
   project=frame;
   if(instant){close();return}
   layers=tone(img);
 },fail(){project=()=>null;close()}}
}