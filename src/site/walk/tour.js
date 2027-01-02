import {stage,cl,sm,X,Y,W as photoWidth,H as photoHeight,renderer,basic} from './stage.js';
import {drawOpening} from './pencil.js';
import {effects} from './effects.js';
import template from './scene.html?raw';
import styles from './scene.css?raw';

export function mount(track,phone,signal,stop){
 const host=track.querySelector('.walk-scene'), home=track.querySelector('.walk-home');
 const day=home.querySelector('.river-frame'),copy=home.querySelector('.river-hero .copy');
 const chrome=home.querySelectorAll('.river-hero > :is(header,footer,.river-winter,.river-inspect)');
 // Restrict transient styles to the affected elements. Custom properties
 // on the whole hero invalidate its SVG paths and all their descendants.
 function controls(opacity='',shift=''){
   for(const node of chrome)node.style.opacity=opacity;
   copy.style.setProperty('--copy-shift',shift);
 }
 const scene=host.shadowRoot || host.attachShadow({mode:'open'});
 scene.innerHTML='<style>'+styles+'</style>'+template;
 for(const link of scene.querySelectorAll('a.phone')){
   link.href='tel:'+phone.replace(/[^+\d]/g,'');
   link.textContent=phone;
 }
 const $=s=>scene.querySelector(s), portal=$('#frame'), hold=$('#hold'), hud=$('#hud'), info=$('#info'), site=$('#site');
 const cover=$('#cover'),hint=$('.hint'),stopLabel=$('#stop'),meter=$('#range span'),fill=$('#fill');
 let c=$('canvas'), opening=true, intro, travel=0, resizeFrame=0, resizeDelay, timeout;
 const root=document.documentElement;
 const on=(target,event,fn)=>target.addEventListener(event,fn,{signal,passive:true});
 const overlay=$('#alive'),jamb=$('#jamb'),pause=$('#pause');
let W,H,L,engine,animate,raf=0,last=-1,targ=0,now=0,frame,clock=0,prev=0,timer,paused=false;

 signal.addEventListener('abort',()=>{
   clearTimeout(timer);clearTimeout(timeout);clearTimeout(resizeDelay);
   cancelAnimationFrame(raf);cancelAnimationFrame(resizeFrame);stopTour();
   intro?.fail();
   if(info.open)info.close();
   root.classList.remove('eft-walk-intro','eft-walk-plan','eft-walk-gutter');
   controls();home.inert=false;home.removeAttribute('style');day.style.removeProperty('transform');
   host.replaceChildren();scene.replaceChildren();
   track.dataset.walk='off';
   if(scrollY>0 && !location.hash)scrollTo({top:Math.max(0,scrollY-(L||0)),behavior:'instant'});
 },{once:true});
 portal.after(overlay,jamb);
 home.inert=true;home.style.visibility='hidden';
 track.dataset.walk='on';
 let lean=false,slowFrames=0,arrivalState;
 function size(keepLength=false){
   W=track.clientWidth;H=innerHeight;
   if(!keepLength)L=Math.round(Math.max(W<740?4650:5550,H*7.7));
   track.style.setProperty('--tour-length',L+'px');
   track.style.setProperty('--tour-height',H+'px');
   host.style.setProperty('--H',H+'px');
   site.style.setProperty('--sc',Math.min(1600/W,900/H));
   site.style.setProperty('--actual',W+'px');
   const budget=W<740?1120000:2110000;
   const ratio=Math.min(2,devicePixelRatio,2400/W,1860/H,Math.sqrt(budget/(W*H)));
   for(const layer of [c,overlay,jamb]){
     const w=Math.round(W*ratio),h=Math.round(H*ratio);
     if(layer.width!==w)layer.width=w;
     if(layer.height!==h)layer.height=h;
   }
   last=-1;arrivalState=undefined
 }
 // The real React home remains mounted. Project it onto the visible monitor
 // until the camera fills the viewport, then release all transforms.
 function arrive(t){
   const amount=sm(.893,.929,t);
   const state=t>=.9999?'landed':amount?'entering':opening||(lean&&t<.845)?'hidden':'ready';
   if(state!=='entering'&&state===arrivalState)return;
   arrivalState=state;
   if(home.inert!==(t<.9999))home.inert=t<.9999;
   // Keep the full page out of the pencil composition. Let it warm up
   // under the room while the camera is still far from the display.
   home.style.visibility=state==='hidden'?'hidden':'visible';
   host.style.visibility=t>=.9999?'hidden':'visible';
   if(state==='hidden'||state==='landed'){
     controls();
     day.style.removeProperty('transform');
     home.style.transform=''; home.style.clipPath=''; home.style.opacity=amount?'':'.001';
     return;
   }
   // Raster the landing view once with its monitor clip and scale already
   // applied. Otherwise the first partial dissolve allocates a new layer.
   const view=amount?frame:stage(.904,W,H,engine.flat);
   const [x,y,w]=view.mon,sw=w*view.scale,sh=sw*.5625;
   const dx=(x-X)*view.scale,dy=(y-Y)*view.scale;
   // Keep the content centred on the physical display. In portrait the
   // camera travels across it towards the house on the right of the page.
   const z=Math.min(1,Math.max(sw/W,sh/H));
   const tx=sw>=W?0:dx,ty=sh>=H?0:dy;
   // Match the miniature and live photograph pixel-for-pixel while
   // dissolving. Reframe the one remaining picture only after that.
   const width=parseFloat(day.style.getPropertyValue('--w'));
   if(width>0){
     const left=parseFloat(day.style.getPropertyValue('--left'));
     const top=parseFloat(day.style.getPropertyValue('--top'));
     const alignment=1-sm(.929,.998,t);
     const x=(W/2+(dx-tx-sw/2)/z-left)*alignment;
     const y=(H/2+(dy-ty-sh/2)/z-top)*alignment;
     const scale=1+(sw/(width*z)-1)*alignment;
     day.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+scale+')';
   }
   const cut=(v)=>Math.max(0,v)+'px';
   home.style.clipPath='inset('+[cut(H/2+(dy-ty-sh/2)/z),cut(W/2-(dx-tx+sw/2)/z),cut(H/2-(dy-ty+sh/2)/z),cut(W/2+(dx-tx-sw/2)/z)].join(' ')+')';
   home.style.transform='translate('+tx+'px,'+ty+'px) scale('+z+')';
   controls(Math.max(.004,sm(.962,.997,t)),W<=H?Math.max(0,(H-sh/z)*.41)*(1-sm(.955,1,t))+'px':'');
   home.style.opacity=Math.max(.004,amount);
 }
 function studyPoint(){return .646+.082*sm(.49,1,W/H)}
function paint(t){
 frame=stage(t,W,H,engine.flat);if(t<.9999)engine.draw(frame);
 if(t<.96){
 const [x,y,w]=frame.mon,sw=w*frame.scale,sh=sw*.5625;
 let offset=frame.offset*1600/W;
 let left=W*.5+(x-X)*frame.scale-sw*.5,top=H*.5+(y-Y)*frame.scale-sh*.5;
 // In portrait the monitor begins entirely outside the viewport.
 // Prepaint the texture at its initial scale, then align it with the
 // physical display before the monitor begins to fade into view.
 if(t<.177&&W<H)left+=((W-sw)*.5-left)*(1-sm(.123,.177,t));
 portal.style.transform='translate3d('+left+'px,'+top+'px,0) scale('+sw/1600+')';
 // Composite the miniature page during the sketch, before the doors open.
 portal.style.visibility='visible';portal.style.opacity=Math.max(.004,sm(.177,.244,t));
 site.style.opacity=1-sm(.852,.894,t);
 site.style.transform='translate3d('+(-50+offset*100)+'%,-50%,0) scale(var(--sc,1))';
 }else portal.style.visibility='hidden';
 arrive(t);
 if(hud.inert!==(t>.916))hud.inert=t>.916;
 hud.style.opacity=1-sm(.851,.92,t);hud.style.visibility=t>.923?'hidden':'visible';
 cover.style.opacity=1-sm(0,.081,t);
 if(stopLabel.hidden!==(t<.063)){stopLabel.hidden=t<.063;hint.hidden=!stopLabel.hidden}
 let clearView=1-sm(.39,.45,t)*(1-sm(.485,.51,t));
 $('#range').style.opacity=pause.style.opacity=.53+clearView*.47;
 let name=t<.146?'У воды':t<.25?'Терраса':t<.545?'Гостиная':t<studyPoint()-.02?'Кухня и столовая':'Кабинет';
 if(!stopLabel.hidden&&stopLabel.textContent!==name)stopLabel.textContent=name;
 const pos=cl((t-.19)/.663);
 const distance=t<.25?'План дома':(pos*12).toFixed(1).replace('.',',')+' м';
 if(meter.textContent!==distance)meter.textContent=distance;
 fill.style.transform='scaleX('+cl(t/.91)+')';
 last=t
}

 function request(){
   clearTimeout(timer);
   if(!signal.aborted&&!opening&&!raf&&!document.hidden&&engine)raf=requestAnimationFrame(update);
 }
 let velocity=0;
 function update(ms){
   try{tick(ms)}catch{stop()}
 }
 function tick(ms){
 raf=0;if(document.hidden||!engine)return;
 const dt=cl(ms-prev,0,165);prev=ms;
 if(!paused&&!info.open)clock+=Math.min(dt,96)/1000;
 // An anchor jump can skip the whole scene. A flick at the monitor
 // should still finish the zoom instead of replacing it in a single frame.
 const jump=last<0||scrollY>L+H||(scrollY>=L&&now<.68);
 if(jump){velocity=0;now=targ}
 else if(now!==targ||velocity!==0){
  // Critically damped camera carriage. Keep the same velocity when
  // another wheel event arrives or the user reverses the gesture.
  const gate=sm(.085,.147,now)*(1-sm(.253,.34,now));
  const monitor=sm(.692,.825,now);
  const leaving=scrollY>=L;
  // Cap an isolated dropped frame. Under sustained load, advance by
  // elapsed time and defer the hidden page. Keep canvas buffers intact
  // so WebKit doesn't drop its live WebGL surface during the reveal.
  if(!lean){
    slowFrames=dt>53?slowFrames+1:0;
    if(slowFrames>=4)lean=true;
  }
  const secs=(lean?dt:Math.min(dt,45))*.001,rate=18-4*gate-3*monitor+(leaving?6:0),d=now-targ;
  const omega=velocity+rate*d,decay=Math.exp(-secs*rate);
  const drive=leaving ? .58 : .34-.155*gate+.34*sm(.493,.66,now)-.47*monitor;
  const next=targ+(d+omega*secs)*decay;
  velocity=cl((velocity-omega*secs*rate)*decay,-drive,drive);
  now=cl(now+cl(next-now,-secs*drive,secs*drive));
  if(Math.abs(now-targ)<.000032&&Math.abs(velocity)<.0015){now=targ;velocity=0}
 }
 if(now!==last)paint(now);
 if(now<.9999)animate(frame,clock);
 if(now!==targ||velocity!==0||(!paused&&!info.open&&now>.115&&now<.512))request();
 else if(!paused&&!info.open&&now<.965)timer=setTimeout(request,now<.128?94:24)
}

 function onScroll(){
   if(opening)return;
   if(scrollY>=L&&last===1&&targ===1)return;
   if(now===targ&&!velocity&&performance.now()-prev>28)prev=performance.now()-7;
   const progress=cl(scrollY/L);
   // Ease the final few millimetres of movement to rest before the pin
   // releases. Scrolling back follows exactly the same path.
   const end=cl((progress-.93)/.064);
   targ=progress<.93?progress:end>=1?1:.93+.064*end+end*end*(.082-.076*end);
   request()
 }
 pause.onclick=()=>{stopTour();paused=!paused;pause.setAttribute('aria-pressed',paused);pause.title=paused?'Возобновить движение':'Приостановить движение';pause.setAttribute('aria-label',pause.title);request()};

 on(document,'visibilitychange',request);
 on(info,'close',()=>{root.classList.remove('eft-walk-plan');request()});
 function go(y){scrollTo({top:y,behavior:'smooth'})}
 on(window,'scroll',onScroll);
 on(window,'resize',()=>{
   cancelAnimationFrame(resizeFrame);
   clearTimeout(resizeDelay);
   // Collapsing mobile browser chrome can emit a resize on every scroll
   // frame. Keep the camera and buffers stable until it finishes.
   const bar=W===track.clientWidth&&innerWidth<802&&Math.abs(innerHeight-H)<148;
   function reflow(){
     if(W===track.clientWidth&&H===innerHeight)return;
     const len=L,ratio=scrollY/L,tail=scrollY-L;
     size(bar);
     if(L!==len&&!opening)scrollTo({top:ratio>1?L+tail:ratio*L,behavior:'instant'});
     onScroll()
   }
   if(bar)resizeDelay=setTimeout(reflow,135);
   else resizeFrame=requestAnimationFrame(reflow);
 });
 on(window,'hashchange',()=>{if(opening)stop()});
 $('.skip').onclick=()=>{
   stopTour();
   const target=document.getElementById('house-estimate')||document.getElementById('projects');
   target?.scrollIntoView({block:'start',behavior:'instant'});
   const heading=target?.querySelector('h2');
   if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
 };
 function stopTour(){cancelAnimationFrame(travel);travel=0}
for(const evt of ['wheel','touchstart','pointerdown','keydown'])on(window,evt,stopTour);
$('.hint').onclick=()=>{
 stopTour();

 const a=scrollY,b=.32*L,begin=performance.now();
 function forward(ms){
 let p=cl((ms-begin)/5320);
 scrollTo({top:a+(b-a)*sm(0,1,p),behavior:'instant'});
 if(p<1)travel=requestAnimationFrame(forward);else travel=0
 }
 travel=requestAnimationFrame(forward)
}

 $('#range').onclick=()=>{
   const pos=cl((now-.19)/.663);
   $('#here').setAttribute('cy',563-457*pos);
   $('#route').style.strokeDashoffset=100-100*pos;
   info.showModal();root.classList.add('eft-walk-plan')
 };
 $('#back').onclick=$('#close').onclick=()=>info.close();
 $('#desk').onclick=()=>{info.close();go(L*studyPoint())};
 info.addEventListener('click',e=>{if(e.target===info){let b=info.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)info.close()}});
 size();
 intro=drawOpening(scene,stop);
 timeout=setTimeout(stop,13500);
 async function start(){
   const images={};
   await Promise.all(['river','room','gold','kitchen','study','desk','reflect'].map(async id=>{
     const image=new Image();
     image.decoding='async';image.fetchPriority='high';
     image.src='/site-assets/walk-v1/'+id+'.webp';
     await image.decode();images[id]=image;
   }));
   if(signal.aborted)return;
   function fallback(){
     const next=c.cloneNode(false);c.replaceWith(next);c=next;
     engine=basic(c,images);last=-1;request();
   }
   try{engine=renderer(c,images)}catch{fallback()}
   on(c,'webglcontextlost',()=>{try{fallback()}catch{stop()}});
   animate=effects(overlay,images,jamb,signal);
   let reference;
    // Draw one full elevation in scene units. Its glazing, lighting, pet
   // and perspective are the same even when the viewport is very narrow.
   for(const layer of [c,overlay,jamb]){layer.width=photoWidth;layer.height=photoHeight}
   const entrance=stage(0,photoWidth,photoHeight,engine.flat);
   reference=document.createElement('canvas');
   reference.width=photoWidth;reference.height=photoHeight;
   const ctx=reference.getContext('2d');
   // Exercise the sliding panes and the close-up lighting before travel.
   // Snapshot the layers on the GPU, without a synchronous pixel readback.
   animate(stage(.239,photoWidth,photoHeight,engine.flat),0);
   ctx.drawImage(jamb,0,0);ctx.drawImage(overlay,0,0);
   ctx.clearRect(0,0,photoWidth,photoHeight);
   engine.draw(entrance);animate(entrance,0);
   for(const layer of [c,overlay,jamb])ctx.drawImage(layer,0,0);
   size()
 now=targ;paint(targ);animate(frame,clock);
 c.style.opacity=overlay.style.opacity=jamb.style.opacity=1;hold.classList.add('ready');intro.ready(()=>frame,reference);reference=null;

   clearTimeout(timeout);
   await intro.finished;
   if(signal.aborted)return;
   opening=false;
   lean=intro.slow;
   arrive(now);
   if(W!==track.clientWidth||H!==innerHeight)size();
   prev=performance.now();
   onScroll()
 }
 start().catch(stop)
}
