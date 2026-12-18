import {useId,useRef,useState,useLayoutEffect} from 'react';
import WindowConstruction from '../components/WindowConstruction.jsx';
import {sectionWidths,windowGeometry} from '../state/window-products.js';
import {facadeMemberShapes,facadeHeight,moveFacadeRow} from '../calculations/facade-design.js';
import {clamp,snapWindowHeight,movePost,changeSplit} from '../calculations/window-studio.js';

const form=shape=>shape.map(p=>p.map(r=>'M'+r.map(v=>v.join(',')).join('L')+'Z').join('')).join('');
const mm=v=>Math.round(v).toLocaleString('ru-RU');
export default function StudioDrawing({env,context,openings,draft,preview,active,section,choose,selectOpening,change,productChange,startDrag,endDrag,focusField,zoom,project,outside,idle}){
 const svg=useRef(),drag=useRef(),[snap,setSnap]=useState(null),[scale,setScale]=useState(.08);
 const {config:c,box}=draft,{layout,panes,conflicts}=preview,W=env.wall.width,H=Math.max(...env.shape.flat(2).map(p=>p[1]));
 const minX=c?Math.min(...c.posts):box.x,maxX=c?Math.max(...c.posts):box.x+box.width;
 const localTop=zoom&&c?Math.max(facadeHeight(env.shape,minX),facadeHeight(env.shape,maxX),...env.shape.flat(2).filter(p=>p[0]>minX&&p[0]<maxX).map(p=>p[1])):0;
 const lo=zoom&&box?box.sill:0,hi=zoom&&box?box.sill+box.height:zoom&&c?.fullHeight&&c.horizontalHeadMm?c.horizontalHeadMm:localTop||H;
 const fit=zoom?Math.max(1200,maxX-minX):W,left=zoom?(minX+maxX-fit)/2:0,pad=Math.max(fit,hi-lo)*.115;
 const view=drag.current?.view||[left-pad,-hi-pad,fit+2*pad,hi-lo+2*pad].join(' ');
 useLayoutEffect(()=>{
   const el=svg.current;
   const size=()=>setScale(Math.abs(el.getScreenCTM()?.a)||.08);
   const obs=new ResizeObserver(size);obs.observe(el);size();return ()=>obs.disconnect();
 },[view]);
 const unit=Math.min(1/scale,pad/31),font=12*unit,rad=8*unit;
 const pt=e=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current.getScreenCTM().inverse());return [p.x,-p.y];};
 function start(e,kind,item){
   e.stopPropagation();e.preventDefault();
   if(drag.current)return;
   drag.current={kind,item,from:pt(e),draft,view,clientX:e.clientX,clientY:e.clientY,pointer:e.pointerId};svg.current.setPointerCapture(e.pointerId);
 }
 function move(e){
   const d=drag.current;if(!d||e.pointerId!==d.pointer)return;
   if(!d.moved){
     if(Math.hypot(e.clientX-d.clientX,e.clientY-d.clientY)<3)return;
     d.moved=true;startDrag();
   }
   const [x,z]=pt(e),a=d.draft.config,b=d.draft.box;
   const nearest=(v,refs,axis)=>{
     const dest=refs.filter(t=>Number.isFinite(t)&&Math.abs(t-v)<8*unit).sort((u,t)=>Math.abs(u-v)-Math.abs(t-v))[0];
     setSnap(dest==null?null:{axis,value:dest});return dest??Math.round(v/5)*5;
   };
   const anchors=[0,W/2,W,...env.shape.flat(2).map(p=>p[0]),...context.partitions.map(p=>p.x),...openings.filter(o=>!o.facadeId&&o.id!==b?.id).flatMap(o=>[o.x,o.x+o.width])];
   if(d.kind==='post'){
     const v=nearest(x,anchors,'x');
     change({config:movePost(a,d.item,v,W,d.draft.mirror)},true);
   }else if(d.kind==='beam'){
     const value=nearest(z,[env.mauerlatMm,env.wall.height,...openings.filter(o=>!o.facadeId).map(o=>o.sill+o.height)],'z');
     change({config:moveFacadeRow(a,d.item,clamp(value,Number(a.sillMm)+a.boardDepthMm/2+Number(a.clearanceMm)+105,H-100),env)},true);
   }else if(d.kind==='box'){
     const offset=nearest(b.x+x-d.from[0],anchors.flatMap(t=>[t,t-b.width,t-b.width/2]),'x');
     const {sill,guide}=snapWindowHeight(b,b.sill+z-d.from[1],openings,env.wall.height,Math.min(100,8*unit));
     if(guide!=null)setSnap({axis:'z',value:guide});
     change({box:{...b,x:clamp(offset,0,W-b.width),sill}},true);
   }else{
     const {pane,j,length,from,horizontal}=d.item;
     const at=horizontal?pane.y+pane.height-z:x-pane.x;
     productChange(pane,{sections:changeSplit(pane.product,j,(at-from)/length)},true);
   }
 }
 function finish(e,cancel=false){
   if(!drag.current||drag.current.pointer!==e.pointerId)return;
   const d=drag.current;drag.current=null;setSnap(null);if(d.moved)endDrag(cancel?d.draft:null);
 }
 function text(x,z,str,field,rot=0){
   return <text transform={`translate(${x} ${z}) scale(1 -1) rotate(${rot})`} fontSize={font} textAnchor="middle" className={field?'ws-editable':''} onClick={field?()=>focusField(field):undefined}>{str}</text>;
 }
 function handle(x,z,kind,item,key){
   const vertical=kind==='beam'||item?.horizontal;
   return <g key={key} className="ws-grip" style={{cursor:vertical?'ns-resize':'ew-resize'}} onPointerDown={e=>start(e,kind,item)}>
     <circle cx={x} cy={z} r={rad*1.85} fill="transparent"/><circle cx={x} cy={z} r={rad} stroke="#438035" strokeWidth={1.7*unit} fill="white"/>
     <path d={vertical?`M${x} ${z-rad/2}v${rad}`:`M${x-rad/2} ${z}h${rad}`} stroke="#438035" strokeWidth={2*unit}/>
   </g>;
 }
 const pattern=useId().replaceAll(':','');
 const ext=project.settings.external||{},cladding=project.services.externalFinish&&(ext.layoutMode==='walls'?ext.wallFinishes?.[env.wall.id]?.material:ext.cladding);
 const tint=({siding:ext.sidingTone==='dark'?'#424b51':'#f1f0e7',wood:'#d0aa79',metal:'#515c61','metal-st15':'#495559',brick:'#b98268',bitumen:'#67544b'})[cladding];
 const casing=outside&&tint&&ext.trimsEnabled?(ext.openingTone==='dark'?'#31373b':ext.openingTone==='light'?'#fff':tint):null;
 const axes=c?[...c.posts].sort((a,b)=>a-b):[box.x,box.x+box.width];
 return <svg ref={svg} className="ws-elevation" viewBox={view} aria-label={outside?'Вид фасада снаружи':'Развёртка стены изнутри'} onPointerMove={move} onPointerUp={finish} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={finish}>
  <g transform={outside?'translate('+W+' 0) scale(-1 -1)':'scale(1 -1)'}>
   {outside&&tint&&<defs><pattern id={pattern} width="155" height="155" patternUnits="userSpaceOnUse">
    <rect width="155" height="155" fill={tint}/><path d={cladding.startsWith('metal')?'M0 0V155':'M0 0H155'} stroke="#101e2d" opacity=".24" strokeWidth={8}/>
   </pattern></defs>}
   <path d={form(env.shape)} fill={outside?(tint?'url(#'+pattern+')':'#e6e0d5'):'#f6f5eb'} stroke="#98a590" strokeWidth={1.3*unit}/>
   {!outside&&context.partitions.map(p=><path key={p.id} d={`M${p.x} 0V${p.height}`} stroke="#b0a68f" strokeWidth={Math.max(3*unit,p.thickness)} strokeDasharray={8*unit} opacity=".63"><title>{p.label}</title></path>)}
   {openings.filter(o=>idle||o.id!==box?.id&&(!c||o.facadeId!==c.id)).map(o=>{
     const product=project.windowProducts.find(p=>p.openingId===o.id);
     const g=product?.installationGaps;
     return <g key={o.id}>
     {product&&<g transform={'translate('+(o.x+Number(g?.leftMm||0))+' '+(o.sill+Number(g?.bottomMm||0))+')'} pointerEvents="none">
     {casing&&<path d={'M'+windowGeometry(product).vertices.map(pt=>pt.join(',')).join('L')+'Z'} fill="none" stroke={casing} strokeWidth={130}/>}
     <WindowConstruction product={product}/></g>}
     <rect {...(o.type==='window'?{
      role:'button',tabIndex:0,'aria-label':'Выбрать окно '+mm(o.width)+' × '+mm(o.height)+' мм, отступ '+mm(o.x)+' мм',
      style:{cursor:'pointer'},onClick:()=>selectOpening(o.id),
      onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectOpening(o.id);}}
    }:{})} x={o.x} y={o.sill} width={o.width} height={o.height} fill={conflicts.includes(o)||conflicts.some(i=>i.id===o.id)?'#ffd9cb':product?'transparent':'#e1ebeb'} stroke={product?'transparent':'#728b90'} strokeWidth={unit}/></g>})}
   {!idle&&<>
   {c&&layout&&facadeMemberShapes(c,layout).map(m=><path key={m.key} d={form([m.shape])} fill="#d8bc8a" stroke="#9c8053" strokeWidth={unit}/>)}
   {!panes.length&&layout?.windows.map(p=><path key={p.key} transform={`translate(${p.x} ${p.y})`} d={'M'+p.outline.map(pt=>pt.join(',')).join('L')+'Z'} fill="#c4e1e4" stroke="#57828a" strokeDasharray={6*unit} strokeWidth={unit}/>)}
   {panes.map(p=>{
     const product=p.product,horizontal=product.sectionAxis==='horizontal',widths=sectionWidths(product),h=Math.max(...windowGeometry(product).vertices.map(v=>v[1])),w=Number(product.widthMm||product.baseWidthMm);
     const path='M'+windowGeometry(product).vertices.map(pt=>pt.join(',')).join('L')+'Z';
     return <g key={p.id} transform={`translate(${p.x} ${p.y})`}>
       {casing&&<path d={path} fill="none" stroke={casing} strokeWidth={130}/>}
       <WindowConstruction product={product} selected={!outside&&active?.id===p.id}/>
       {!outside&&<>
       <path d={path} data-pane={p.key} stroke={active?.id===p.id?'#468932':'#356572'} strokeWidth={unit*(active?.id===p.id?2.5:1)} fill={active?.id===p.id?'#64be5523':'transparent'} style={{cursor:box?'move':'pointer'}}
         onPointerDown={e=>{
           const [x,z]=pt(e),pos=horizontal?p.y+h-z:x-p.x;
           let sum=0;const idx=widths.findIndex(v=>(sum+=v)>=pos);
           choose(p,Math.max(0,idx));if(box)start(e,'box');
         }}/>
       {active?.id===p.id&&widths.length>1&&widths.map((length,j)=>{
         const offset=widths.slice(0,j).reduce((a,b)=>a+b,0),at=offset+length;
         return <g key={j}>{j===section&&<rect pointerEvents="none" fill="#428f4122" x={horizontal?0:offset} y={horizontal?h-at:0} width={horizontal?w:length} height={horizontal?length:h}/>}
           {j<widths.length-1&&handle(horizontal?w/2:at,horizontal?h-at:h*.39,'split',{pane:p,j,length:length+widths[j+1],from:offset,horizontal},j)}</g>;
       })}
       </>}
     </g>;
   })}
   {!outside&&<>
   <g pointerEvents="none" stroke="#bc3924" fill="#d832201e" strokeWidth={2*unit}>
    {preview.issues.map((v,i)=>{
      const pane=panes.find(p=>p.key===v.key)||layout?.windows.find(p=>p.key===v.key);
      if(pane)return <rect key={i} x={pane.x} y={pane.y} width={pane.width} height={pane.height}/>;
      if(v.from!=null||v.x!=null){
        const x=v.from??v.x,width=Math.max(4*unit,(v.to??x)-x);
        return <rect key={i} x={x} y={0} width={width} height={env.wall.height}/>;
      }
      if(box)return <rect key={i} x={box.x} y={box.sill} width={box.width} height={box.height}/>;
      return null;
    })}
   </g>
   {c&&layout?.members.filter(m=>m.key.startsWith('header-')||m.transomId).map(m=>handle((m.a[0]+m.b[0])/2,m.a[1],'beam',m.key,m.key))}
   {c&&c.posts.map((x,i)=>handle(x,Math.min(facadeHeight(env.shape,x),c.fullHeight?c.horizontalHeadMm||H:c.transomMm)*.5,'post',i,'p'+i))}
   {snap&&<path d={snap.axis==='x'?`M${snap.value} 0V${H}`:`M0 ${snap.value}H${W}`} stroke="#dd7529" strokeWidth={unit*1.7} strokeDasharray={unit*6} pointerEvents="none"/>}
   {!zoom&&<><path d={`M0 ${H+pad*.46}H${W} M0 ${H+pad*.34}v${pad*.24}M${W} ${H+pad*.34}v${pad*.24}`} stroke="#507165" strokeWidth={unit}/>
   {text(W/2,H+pad*.55,mm(W)+' мм')}</>}
   {axes.map((v,i)=>i>0&&<g key={i}>
     <path stroke="#507165" strokeWidth={unit} d={`M${axes[i-1]} ${lo-pad*.55}H${v} M${axes[i-1]} ${lo}V${lo-pad*.7} M${v} ${lo}V${lo-pad*.7}`}/>
     {v-axes[i-1]>unit*34&&text((v+axes[i-1])/2,lo-pad*.46,mm(v-axes[i-1]),box?'width':'axis-'+i)}
   </g>)}
   {box&&text(box.x+box.width+16*unit,box.sill+box.height/2,mm(box.height),'height',-90)}
   {c&&!c.fullHeight&&text(maxX+22*unit,c.transomMm/2,mm(c.transomMm),'bar',-90)}
   </>}
   </>}
  </g>
 </svg>;
}
