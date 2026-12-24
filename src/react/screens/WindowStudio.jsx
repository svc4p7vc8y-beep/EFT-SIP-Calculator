import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {X,Undo2,Redo2,Check,Copy,Plus,ChevronLeft,ChevronRight,Maximize2,Minimize2} from 'lucide-react';
import {useProject} from '../state/ProjectContext.jsx';
import {calculateProject} from '../calculations/estimate-engine.js';
import {calculateProductionCutting} from '../calculations/production-cutting.js';
import {facadeEnvelope,facadeHeight,facadeLayout,removeFacade,resetFacadePanePositions,moveFacadeTransom} from '../calculations/facade-design.js';
import {wallFacade,elevationOpenings} from '../calculations/elevation-workbench.js';
import {elevationContext} from '../calculations/elevation-context.js';
import {createWindowFromDesign,WINDOW_DESIGN_LIBRARY,glazingKind,sectionWidths} from '../state/window-products.js';
import {LibraryPicker} from './WindowLibrary.jsx';
import {confirmWindowPrice} from '../state/window-price-confirmation.js';
import {fitWindowChoice} from '../state/window-choice.js';
import {clamp,floorOf,studioOpening,studioDraft,studioPreview,studioCost,postGap,freeRanges,fitRange,splitAxes,redistribute,movePost,ridgeDoor,sash,changeSplit,setSectionSize,deleteStudioWindow} from '../calculations/window-studio.js';
import WindowChoices from '../components/WindowChoices.jsx';
import WindowConfigurator from './WindowConfigurator.jsx';
import FacadeParameters,{FacadeIssueList} from './FacadeParameters.jsx';
import StudioDrawing from './WindowStudioDrawing.jsx';
import './structural-wall-editor.css';
import './window-studio.css';

const money=n=>Math.round(n).toLocaleString('ru-RU')+' ₽';
const modes=[['window','Окно / дверь','M10 5H38V31H10Z M24 5V31 M24 6L37 18L24 30'],['panorama','Панорама','M2 5H46V31H2Z M17 5V31 M31 5V31'],['facade','Витраж','M2 13L24 2L46 13V32H2Z M2 18H46 M16 6V32 M32 6V32 M24 2V18']];
const openingNames={fixed:'Глухая',turn_left:'Окно · петли слева',turn_right:'Окно · петли справа',tilt:'Откидная',tilt_turn_left:'П/О слева',tilt_turn_right:'П/О справа',door_left:'Дверь · петли слева',door_right:'Дверь · петли справа',bottom_hinged_transom:'Фрамуга'};
function Field({id,name,value,set,min=0,max=50000,step=50}){
 const [typing,type]=useState(null);
 const update=v=>{type(null);if(Number.isFinite(v)&&v!==value)set(clamp(v,min,max));};
 return <div className="ws-number"><label htmlFor={'ws-'+id}>{name}</label><div>
  <button aria-label={'Уменьшить '+name} disabled={value<=min} onClick={()=>update(value-step)}>−</button>
  <input id={'ws-'+id} inputMode="decimal" type="number" step={step} value={typing??Math.round(value*10)/10} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}} onBlur={e=>update(e.target.valueAsNumber)}/>
  <button aria-label={'Увеличить '+name} disabled={value>=max} onClick={()=>update(value+step)}>+</button>
 </div></div>;
}
function LeafSize({value,index,onCommit,onSelect,horizontal,selected}){
 const [text,type]=useState(null),[error,warn]=useState('');
 const label=(horizontal?'Высота':'Ширина')+' секции №'+(index+1)+', мм';
 return <label className="ws-leaf-size" data-selected={selected}><span>№{index+1}</span>
   <input aria-label={label} title={label} inputMode="decimal" value={text??Number(value.toFixed(1))}
     onFocus={e=>{onSelect();e.target.select();}} onClick={e=>e.target.select()}
     onChange={e=>{type(e.target.value);warn('');}}
     onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.preventDefault();type(null);warn('');}}}
     onBlur={()=>{
       if(text==null)return;
       type(null);
       try{onCommit(Number(text.replace(',','.')));warn('');}
       catch(e){warn(e.message);}
     }}/>
   {error&&<small role="alert">{error}</small>}
 </label>;
}
function Costs({preview,config}){
 const [result,show]=useState(null);
 useEffect(()=>{
   if(!preview.next||preview.errors.length)return;
   const timer=setTimeout(()=>{
     try{const p=preview.next;show({preview,...studioCost(calculateProject(p).lines,preview.panes,config,p)});}
     catch(error){show({preview,error:error.message});}
   },240);
   return ()=>clearTimeout(timer);
 },[preview,config]);
 if(preview.errors.length)return <div className="ws-totals">Расчёт после исправления ошибок</div>;
 if(result?.preview!==preview||result.error)return <div className="ws-totals">{result?.preview===preview?result.error:'Пересчёт…'}</div>;
 return <div className="ws-totals" aria-live="polite">
   <div>В смете {result.included} из {result.count}<b>{result.area.toFixed(2)} м²</b></div>
   <div>Остекление<b>{money(result.windows)}</b></div>
   {config&&<div>Каркас<b>{money(result.frame)}</b></div>}
   <div>Монтаж<b>{money(result.installation)}</b></div>
   {!!result.extras&&<div>Дополнения<b>{money(result.extras)}</b></div>}
   <div>Всего ориентир<b>{result.pending?'Уточните цену':money(result.windows+result.frame+result.installation+result.extras)}</b></div>
 </div>;
}

function Modal({title,close,children}){
 const ref=useRef();
 useLayoutEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close();},[]);
 return <dialog className="ws-modal" ref={ref} aria-label={title} onCancel={e=>{e.stopPropagation();e.preventDefault();close();}}>
  <div className="ws-line"><strong>{title}</strong><button aria-label="Закрыть" onClick={close}><X size={18}/></button></div>
  {children}
 </dialog>;
}
function WallMap({walls,wall,select}){
 const [floor,setFloor]=useState(null),current=walls.filter(s=>s.floor===(floor||wall.floor));
 const points=current.flatMap(w=>[w.planStart,w.planEnd]),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys),p=Math.max(w,h)/9;
 const choose=s=>{setFloor(null);if(s.id!==wall.id)select(s);};
 const plan=large=><svg aria-hidden={!large} viewBox={[Math.min(...xs)-p,Math.min(...ys)-p,w+2*p,h+2*p].join(' ')}>
  {current.map((s,i)=>{
   const [x,y]=s.planStart,[a,b]=s.planEnd,color=s===wall?'#42822c':'#556c60';
   return <g key={s.id} {...(large?{role:'button',tabIndex:0,'aria-label':s.name||s.id,onClick:()=>choose(s),onKeyDown:e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();choose(s);}}}:{})}>
    <line x1={x} y1={y} x2={a} y2={b} stroke={color} strokeWidth={p*(large?.14:.66)}/>
    {large&&<><line x1={x} y1={y} x2={a} y2={b} stroke="transparent" strokeWidth={p*.85}/>
     <circle cx={(x+a)/2} cy={(y+b)/2} r={p*.37} fill={color}/>
     <text x={(x+a)/2} y={(y+b)/2+p*.115} textAnchor="middle" fill="white" fontSize={p*.34}>{i+1}</text></>}
   </g>;
  })}
 </svg>;
 return <><button className="ws-map" aria-label="Выбор стены на плане" onClick={()=>setFloor(wall.floor)}>{plan(false)}</button>
 {floor&&<Modal title="Выберите стену на плане" close={()=>setFloor(null)}>
   <div className="ws-pills">{[...new Set(walls.map(s=>s.floor))].map(n=><button key={n} aria-pressed={floor===n} onClick={()=>setFloor(n)}>{n} этаж</button>)}</div>
   {plan(true)}
   <div className="ws-pills">{current.map((s,i)=><button key={s.id} aria-pressed={wall===s} onClick={()=>choose(s)}>{i+1} · {Math.round(s.width)} мм</button>)}</div>
 </Modal>}</>;
}
export default function WindowStudio({embedded,dockApi,onWall,openingId,initialFloor=1,close}){
 const {project,commit}=useProject(),dialog=useRef();
 const source=useMemo(()=>{
   try{
     const report=calculateProductionCutting(project,calculateProject(project));
     const walls=report.surfaces.filter(s=>s.exterior&&s.planStart&&s.planEnd&&s.width>0);
     return {report,walls};
   }catch(error){return {walls:[],error:error.message};}
 },[project]);
 const [target,pickTarget]=useState(()=>({id:openingId,floor:initialFloor}));
 const {walls,report}=source;
 const wall=walls.find(w=>w.id===target.wallId)||walls.find(w=>target.id&&elevationOpenings(project,w).some(o=>o.id===target.id))||walls.find(w=>w.floor===target.floor)||walls[0];
 const [applied,setApplied]=useState(false);
 const dirty=useRef(false);
 const saver=useRef(),[pending,ask]=useState(null),[clip,copyPane]=useState(null);
 const proceed=t=>{dirty.current=false;ask(null);if(t.exit){close();return;}setApplied(false);pickTarget({...t,nonce:crypto.randomUUID()});};
 const go=t=>{if(dirty.current)ask(t);else proceed(t);};
 const exit=()=>{const canLeave=!dirty.current;go({exit:true});return canLeave};
 useLayoutEffect(()=>{
   if(!dockApi)return;
   dockApi.current={walls,select:id=>{if(id!==wall?.id)go({wallId:id})},close:exit};
   return ()=>{dockApi.current=null};
 });
 useEffect(()=>{onWall?.(wall)},[wall,onWall]);
 useLayoutEffect(()=>{const el=dialog.current;if(embedded)el.show();else el.showModal();return ()=>el.close();},[embedded]);
 return <dialog ref={dialog} className="ws-shell" aria-label="Конструктор окон и фасадов" onCancel={e=>{e.preventDefault();exit();}} onKeyDown={e=>e.stopPropagation()}>
   <header className="ws-top"><strong>Окна и фасады</strong>
    {wall&&<><WallMap wall={wall} walls={walls} select={s=>go({wallId:s.id})}/>
    <select aria-label="Стена остекления" value={wall.id} onChange={e=>go({wallId:e.target.value})}>{walls.map(w=><option key={w.id} value={w.id}>{w.floor} этаж · {w.name||w.id} · {Math.round(w.width)} мм</option>)}</select></>}
    <button onClick={exit} className="ws-exit" aria-label="Закрыть конструктор"><X size={19}/></button>
   </header>
   {wall?<Editor key={wall.id+'-'+(target.id||'')+'-'+(target.mode||'')+(target.nonce||'')} {...{project,wall,report,dirty,go,target,applied,setApplied,saver,clip,copyPane}}
    apply={(next,id)=>{dirty.current=false;commit(()=>next);pickTarget({wallId:wall.id,id,nonce:crypto.randomUUID()});setApplied(true);}}/>:<p role="alert">{source.error||'Нарисуйте наружный контур дома на плане.'}</p>}
   {pending&&<Modal title="Есть неприменённые изменения" close={()=>ask(null)}>
     <p>Сохранить изменения остекления в проекте перед переходом?</p>
     <div className="ws-pills"><button className="ws-apply" onClick={()=>{ask(null);if(saver.current())proceed(pending);}}>Применить изменения</button>
     <button onClick={()=>proceed(pending)}>Без сохранения</button><button onClick={()=>ask(null)}>Остаться</button></div>
   </Modal>}
 </dialog>;
}

function Editor({project,report,wall,dirty,go,apply,target,applied,setApplied,saver,clip,copyPane}){
 const env=useMemo(()=>facadeEnvelope(report,wall.id),[report,wall]);
 const context=useMemo(()=>elevationContext(project,report,wall),[project,report,wall]);
 const all=useMemo(()=>elevationOpenings(project,wall),[project,wall]);
 const existing=wallFacade(project,wall);
 const current=studioOpening(all,target,existing);
 const idle=!!target.idle||(!target.mode&&!current&&!existing&&!!target.wallId);
 const mode=target.mode||((current?.facadeId||(!current&&existing))?(existing?.fullHeight?'panorama':'facade'):'window');
 const [draft,update]=useState(()=>{
   const d=studioDraft(project,env,mode,current?.id,context.partitions);
   if(target.glass&&d.box){
     d.product=createWindowFromDesign(WINDOW_DESIGN_LIBRARY.find(i=>i.id==='glass-right'),{openingId:d.box.id});
     const {widthMm:width,heightMm:height}=d.product;
     d.box={...d.box,x:Math.round(d.box.x+(d.box.width-width)/2),width,height,sill:0};
   }
   if(target.copy&&d.box){
     const {product:old,box}=target.copy;
     if(old&&box){
       d.product={...structuredClone(old),id:crypto.randomUUID(),openingId:d.box.id,mark:(old.mark||'Окно')+' · копия',quantity:1};
       d.box={...d.box,x:Math.round(d.box.x+(d.box.width-box.width)/2),width:box.width,height:box.height,sill:box.sill};
     }
   }
   return d;
 });
 const [paneKey,selectKey]=useState(current?.facadeWindowKey||''),[leaf,selectLeaf]=useState(0),[zoom,setZoom]=useState(()=>window.innerWidth<=1024);
 const [message,notify]=useState(''),[axis,setAxis]=useState(1),[showAdvanced,advance]=useState(false);
 const history=useRef({past:[],future:[]}),scroll=useRef(),original=useRef(draft);
 const preview=useMemo(()=>idle?{panes:[],conflicts:[],issues:[],errors:[],warnings:[]}:studioPreview(project,env,draft),[project,env,draft,idle]);
 const {config:c,box}=draft,{panes,errors,next}=preview;
 const active=panes.find(p=>p.key===paneKey)||panes[0],product=active?.product;
 const section=Math.min(leaf,(product?.sections?.length||1)-1);
 const saved=!!(box?all.some(o=>o.id===box.id):existing);

 const choose=(p,i=0)=>{selectKey(p.key);selectLeaf(i);if(c){const j=c.posts.findIndex(x=>x>p.x);setAxis(clamp(j,0,c.posts.length-1));}};
 const record=()=>{const h=history.current;h.past=[...h.past.slice(-39),draft];h.future=[];};
 function change(patch,continuous=false){
   if(!continuous)record();
   dirty.current=true;setApplied(false);notify('');update({...draft,...patch});
 }
 function back(redo=false){
   const {past,future}=history.current,from=redo?future:past,to=redo?past:future;
   if(from.length){to.push(draft);const d=from.pop();dirty.current=d!==original.current;update(d);notify('');setApplied(false);}
 }
 function patch(config){change({config:{...c,...config}});}
 function setBox(p){change({box:{...box,...p},product:product||draft.product});}
 function editProduct(pane,changes,continuous=false){
   const item={...pane.product,...changes};
   if(changes.sections&&['manual','parametric'].includes(item.price?.mode))item.geometryPriceReview=true;
   const fitted=changes.sections&&!['manual','parametric'].includes(item.price?.mode)?fitWindowChoice(next,item):item;
   if(!c)return change({product:fitted},continuous);
   const windowOverrides={...c.windowOverrides,[pane.key]:{...c.windowOverrides?.[pane.key],productTemplate:fitted}};
   change({config:{...c,windowOverrides}},continuous);
 }
 function advancedCommit(fn){
   try{
     const copy=structuredClone(next),edited=fn(copy)||copy;
     const item=edited.windowProducts.find(p=>p.openingId===active.id);
     if(!item)return;
     if(item.id!==active.product.id)item.quantity=1;
     const presets=edited.windowPresets;
     if(c)change({config:{...c,windowOverrides:{...c.windowOverrides,[active.key]:{...c.windowOverrides?.[active.key],productTemplate:item}}},presets});
     else{
       const raw=floorOf(edited,wall.floor).openings.find(o=>o.id===active.id);
       change({product:item,presets,box:{...box,width:raw.width*1000,height:raw.height*1000}});
     }
   }catch(e){notify(e.message);}
 }
 const [review,setReview]=useState(false),[request,setRequest]=useState(null);
 const [cut,setCut]=useState(null);
 function checkCut(){
   if(!next||errors.length){setReview(true);return;}
   try{
     const report=calculateProductionCutting(next,calculateProject(next));
     const surfaces=report.surfaces.filter(s=>s.id===wall.id||s.parentWallId===wall.id);
     const blocked=surfaces.filter(s=>s.blocked);
     const notes=blocked.flatMap(s=>{
       const reasons=report.issues.filter(t=>t.target===s.id&&t.code!=='FACADE_NODE');
       return reasons.length?reasons.map(t=>[t.message,...(t.blockers||[]).map(b=>b.name)].filter(Boolean).join(' · ')):[s.name+' — проверьте раскрой в разделе производства.'];
     });
     setCut({preview,notes,hasGable:surfaces.length>1});
   }catch(e){setCut({preview,notes:['Не удалось проверить раскрой. '+e.message]});}
   setReview(true);
 }
 const advanced=useRef(null);
 useEffect(()=>{if(!errors.length&&!preview.warnings.length)setReview(false);},[errors.length,preview.warnings.length]);
 const ranges=c?freeRanges(wall,all.filter(o=>o.facadeId!==c.id)):[];
 function jump(v){
   setReview(false);
   const key=v.target;
   if(key==='pane'){
     const pane=panes.find(p=>p.key===v.key);if(pane)choose(pane);
     advance(true);
   }else if(key==='axis'){
     setAxis(v.index);setZoom(false);
   }else if(!['left','width','height','gap','bar','sill','fit','range'].includes(key)){
     advanced.current.open=true;setRequest({...v});return;
   }
   requestAnimationFrame(()=>{
     const el=scroll.current.querySelector('#ws-'+key)||scroll.current.querySelector('#ws-range');
     if(key==='range'&&el)el.open=true;
     el?.scrollIntoView({block:'center'});el?.focus({preventScroll:true});if(el?.type==='number')el.select();
   });
 }
 function setRange(interval){
   const fitted=fitRange(c,interval);
   if(!fitted)return;
   change({config:fitted,mirror:false});setAxis(0);setZoom(false);
   notify('Участок от '+Math.round(interval[0])+' мм. Пролётов по ширине — '+(fitted.posts.length-1)+'.');
 }
 const axisIndex=c?Math.min(axis,c.posts.length-1):0;
 const focusField=id=>{
   if(id.startsWith('axis-')){setAxis(Number(id.slice(5)));id='axis';}
   requestAnimationFrame(()=>{const el=scroll.current?.querySelector('#ws-'+id);el?.focus();el?.select();});
 };
 const adjustPost=v=>change({config:movePost(c,axisIndex,v,wall.width,draft.mirror)});
 const flash=()=>{scroll.current?.scrollTo({top:0,behavior:'smooth'});};
 function door(){
   try{
     const config=ridgeDoor(c,env),key='lower-1';
     const view=studioPreview(project,env,{...draft,config}),center=view.panes.find(p=>p.key===key);
     if(!center)throw Error(view.errors[0]||'Проверьте отметку перемычки.');
     const template={...center.product,sectionAxis:'vertical',sections:[sash('door_left',0),sash('door_right',1)]};
     config.windowOverrides={...config.windowOverrides,[key]:{productTemplate:fitWindowChoice(view.next,template)}};
     change({config,mirror:true});choose(center);
   }catch(e){notify(e.message);}
 }
 function save(){
   if(!next||!active||errors.length){setReview(true);return;}
   const removed=existing&&c&&all.filter(o=>o.facadeId===c.id&&!panes.some(p=>p.id===o.id));
   if(removed?.length&&!window.confirm('После перестроения будут удалены прежние секции ('+removed.length+'). Применить новую схему?'))return;
   history.current={past:[],future:[]};original.current=draft;
   apply(next,active.id);return true;
 }

 useLayoutEffect(()=>{saver.current=save;});
 function discard(){
   if(!saved){dirty.current=false;go({wallId:wall.id,idle:true});return;}
   if(!window.confirm(c?'Удалить весь фасад вместе с его каркасом и окнами?':'Удалить окно из плана и сметы?'))return;
   apply(c?removeFacade(project,c.id,wall.floor):deleteStudioWindow(project,wall.floor,box.id));
 }
 function panePatch(key,patchValue){
   const overrides={...c.windowOverrides},v={...overrides[key]};
   if(patchValue)Object.assign(v,patchValue,'enabled' in patchValue?{}:{restrictToBay:true});
   else for(const k of ['xMm','widthMm','sillMm','heightMm'])delete v[k];
   overrides[key]=v;patch({windowOverrides:overrides});
 }
 const base=useMemo(()=>c&&active&&facadeLayout(resetFacadePanePositions(structuredClone(c)),env).windows.find(p=>p.key===active.key),[c,active,env]);
 const disabled=Object.keys(c?.windowOverrides||{}).filter(key=>c.windowOverrides[key]?.enabled===false);
 const [outside,showOutside]=useState(false);
 const span=c?c.posts.at(-1)-c.posts[0]:0;
 const divisions=product?sectionWidths(product):[],j=Math.min(section,divisions.length-2);
 function repeatSettings(){
   if(!product||!c)return;
   const overrides={...c.windowOverrides};
   const related=panes.filter(p=>p.key!==active.key&&p.product.shape===product.shape&&Math.abs(p.y-active.y)<1);
   for(const p of related){
     const sections=product.sections.map((s,i)=>({...s,ratio:divisions[i],widthMm:null}));
     const item={...p.product,sections,sectionAxis:product.sectionAxis,profile:product.profile,glazing:product.glazing};
     if(item.price?.mode==='manual')item.geometryPriceReview=true;
     overrides[p.key]={...overrides[p.key],productTemplate:fitWindowChoice(next,item)};
   }
   if(related.length)patch({windowOverrides:overrides});
   notify('Скопировано в другие изделия того же ряда и формы — '+related.length);
 }
 return <div className="ws-main" onKeyDown={e=>{
   if(e.target.closest('input,select,textarea'))return;
   if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();back(e.shiftKey||e.key.toLowerCase()==='y');}
 }}>
  <section className="ws-work">
   <div className="ws-tools">
    <button aria-pressed={outside} onClick={()=>showOutside(!outside)}>{outside?'Изнутри':'Фасад'}</button>
    <div className="ws-fill"/>
    <button disabled={idle} onClick={checkCut} aria-label="Проверить раскрой стены и фронтона">Раскрой</button>
    <button disabled={!history.current.past.length} onClick={()=>back()} aria-label="Отменить правку"><Undo2 size={17}/></button>
    <button disabled={!history.current.future.length} onClick={()=>back(true)} aria-label="Повторить правку"><Redo2 size={17}/></button>
    <button aria-label="Увеличить остекление" disabled={outside||idle} aria-pressed={zoom&&!outside&&!idle} onClick={()=>setZoom(!zoom)}>{zoom?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button>
   </div>
   <StudioDrawing {...{env,context,draft,preview,active,choose,section,change,focusField,zoom:!idle&&!outside&&zoom,project,outside,idle}} openings={all} selectOpening={id=>go({wallId:wall.id,id})} productChange={editProduct} startDrag={record} endDrag={old=>{if(old){update(old);dirty.current=old!==original.current;history.current.past.pop();}}}/>
   {outside?<div className="ws-key">Снаружи · для редактирования выберите «Изнутри»</div>:<div className="ws-key"><span><i/>Выбрано</span><span>┆ Перегородка</span><span>⊙ Потяните за ручку</span></div>}
   {!idle&&<Costs preview={preview} config={c}/>}
  </section>
  <aside className="ws-panel">
   {review&&<section className="ws-scroll ws-checks">
     <div className="ws-line"><strong>{errors.length?'Нужно исправить · '+errors.length:'Геометрия · ошибок нет'}</strong>
       <button aria-label="Закрыть проверку" onClick={()=>setReview(false)}><X size={16}/></button></div>
     {cut?.preview===preview&&<div role="status" className="ws-cut-result">
       <b>{cut.notes.length?'Раскрой требует проверки':(cut.hasGable?'Стена и фронтон':'Стена')+' · раскрой без блокировок'}</b>
       {cut.notes.map((note,i)=><p className="ws-warning" key={i}>{note}</p>)}
       {cut.notes.length>0&&c&&<button onClick={()=>jump({target:'inset'})}>Проверить отступ от кровли</button>}
     </div>}
     {errors.length>0&&<><small>Выберите ошибку для перехода к настройке. Красным отмечены проблемные участки.</small>
       <FacadeIssueList issues={preview.issues} onSelect={jump}/></>}
     {preview.warnings.length>0&&<><strong>Не мешают применить · {preview.warnings.length}</strong>
       {preview.warnings.map((w,i)=><p className="ws-warning" key={i}>{w}</p>)}</>}
   </section>}
   <div className="ws-scroll" ref={scroll} style={review?{display:'none'}:undefined}>
    <div className="ws-line"><strong>Остекление</strong>
     <button onClick={()=>go({wallId:wall.id,mode:'window'})}><Plus size={15}/>Новое окно</button>
    </div>
    {clip&&<button onClick={()=>go({wallId:wall.id,mode:'window',copy:clip})}>Вставить копию · {Math.round(clip.box.width)} × {Math.round(clip.box.height)}</button>}
    <div className="ws-modes">{modes.map(([id,label,path])=><button key={id} aria-pressed={!idle&&draft.mode===id} onClick={()=>{if(idle||draft.mode!==id)go({wallId:wall.id,mode:id,id:id==='window'?all.find(o=>o.type==='window'&&!o.facadeId)?.id:undefined});}}>
     <svg viewBox="0 0 48 35"><path d={path} stroke="currentColor" strokeWidth="1.8" fill="#def0f1" strokeLinejoin="round"/></svg>{label}
    </button>)}</div>
    <div className="ws-pills">
     <button onClick={()=>go({wallId:wall.id,mode:'window',glass:true,nonce:crypto.randomUUID()})}>＋ Стеклянная дверь</button>
     <button onClick={()=>go({wallId:wall.id,mode:'wide'})}>＋ Панорама без стоек</button>
    </div>
    {all.some(o=>o.type==='window'&&!o.facadeId)&&<div className="ws-pills">{all.filter(o=>o.type==='window'&&!o.facadeId).map((o,i)=><button key={o.id} aria-pressed={box?.id===o.id} onClick={()=>{if(idle||box?.id!==o.id)go({wallId:wall.id,id:o.id});}}>{glazingKind(project.windowProducts.find(p=>p.openingId===o.id))==='window'?'ОК-':'Дверь '}{i+1} · {Math.round(o.width)}×{Math.round(o.height)}</button>)}</div>}
    {idle?<p>Выберите тип остекления или окно на развёртке.</p>:<>
    {product&&next&&<LibraryPicker key={active.id} project={next} current={product} studio onPrice={patch=>editProduct(active,patch)} onChoose={item=>{editProduct(active,item);selectLeaf(0);notify('Эскиз выбран. Проверьте и примените изменения.');}}/>}
    <div className="ws-pills">
     {box&&product&&<button onClick={()=>{copyPane({box,product});notify('Скопировано · выберите стену и нажмите «Вставить копию»');}}><Copy size={15}/>Копировать</button>}
     <button className="ws-delete" onClick={discard}>{!saved?'Убрать эскиз':box?'Удалить окно':'Удалить фасад'}</button>
    </div>
    {box?<><div className="ws-grid">
      <Field id="width" name="Ширина проёма" min={100} value={box.width} set={width=>setBox({width})}/>
      <Field id="height" name="Высота проёма" min={100} value={box.height} set={height=>setBox({height})}/>
      <Field id="left" name="От начала стены" value={box.x} set={x=>setBox({x})}/>
      <Field id="sill" name="От пола" value={box.sill} set={sill=>setBox({sill})}/>
      <Field id="top" name="От верха стены" value={wall.height-box.height-box.sill} max={wall.height-box.height} set={v=>setBox({sill:wall.height-box.height-v})}/>
    </div>
    <div className="ws-pills">
     <button onClick={()=>setBox({x:(wall.width-box.width)/2})}>По центру</button>
     <button onClick={()=>setBox({height:box.height+box.sill,sill:0})}>До пола</button>
     {saved&&<button disabled={!product} onClick={()=>go({wallId:wall.id,mode:'window',copy:{box,product}})}><Copy size={14}/>Повторить</button>}
    </div></>:<>
    {!c.fullHeight&&preview.layout?.members.some(m=>m.key.startsWith('cap-')&&Math.abs(m.a[1]-m.b[1])<.001)&&<button aria-pressed={!!c.extendEdgePosts} onClick={()=>patch({extendEdgePosts:!c.extendEdgePosts})}>Довести крайние стойки до верха прямой балки</button>}
    <details id="ws-range" tabIndex={-1}>
      <summary>Свободные участки · {ranges.length}</summary>
      <p>От начала стены, мм. При выборе подгоняются ширина и число пролётов. Проёмы на плане сохраняются.</p>
      {ranges.map(([a,b])=>{
        const fitted=fitRange(c,[a,b]);
        return <button key={a} className="ws-segment" disabled={!fitted} onClick={()=>setRange([a,b])}>
          <span>{Math.round(a)} – {Math.round(b)}</span>
          <b>{Math.floor(b-a)} мм · {fitted?(fitted.posts.length-1)+' пр.':'мало места'}</b>
        </button>;
      })}
      {!ranges.some(v=>fitRange(c,v))&&<p>Нет места даже на один пролёт. Выберите другую стену или измените проёмы на плане.</p>}
    </details>
    <div className="ws-grid">
     <Field id="width" name="Ширина по осям" value={span} min={postGap(c)*(c.posts.length-1)} max={wall.width-c.plies*c.boardWidthMm} set={v=>{
       const start=clamp(c.posts[0]+(span-v)/2,c.plies*c.boardWidthMm/2,wall.width-c.plies*c.boardWidthMm/2-v);
       patch({posts:span>0?c.posts.map(x=>start+(x-c.posts[0])*v/span):splitAxes(start,start+v,c.posts.length-1)});
     }}/>
     {c.fullHeight?<Field id="height" name="Верх балки" min={300} value={c.horizontalHeadMm||Math.round(facadeHeight(env.shape,c.posts[0]))} set={horizontalHeadMm=>patch({horizontalHeadMm})}/>:
      <Field id="bar" name="Ось перемычки" min={100} value={c.transomMm} set={v=>patch(moveFacadeTransom(c,'main',v))}/>}
     <Field id="sill" name="Низ изделий" value={c.sillMm} set={sillMm=>patch({sillMm})}/>
     <Field id="gap" name="Зазор монтажа" value={c.clearanceMm} step={5} max={300} set={clearanceMm=>patch({clearanceMm})}/>
    </div>
    <div className="ws-line"><b>Пролёты</b><span>По осям от {postGap(c)-1} мм</span></div>
    <div className="ws-pills">{[1,2,3,4,5].map(n=><button key={n} aria-pressed={n===c.posts.length-1} disabled={n*postGap(c)>span} onClick={()=>patch(redistribute(c,splitAxes(c.posts[0],c.posts.at(-1),n)))}>{n}</button>)}
     <button disabled={c.posts.length>=12||span<postGap(c)*c.posts.length} onClick={()=>patch(redistribute(c,splitAxes(c.posts[0],c.posts.at(-1),c.posts.length)))}>＋</button>
    </div>
    <div className="ws-pills">
     {!c.fullHeight&&<button onClick={door}>Дверь под коньком</button>}
     <button aria-pressed={draft.mirror} onClick={()=>{
       const p=c.posts,last=p.length-1;
       change({mirror:!draft.mirror,config:draft.mirror?c:{...c,posts:p.map((v,i)=>(v+p[0]+p[last]-p[last-i])/2)}});
     }}>Симметрия</button>
     <button onClick={()=>patch({posts:splitAxes(c.posts[0],c.posts.at(-1),c.posts.length-1)})}>Поровну</button>
    </div>
    {Object.values(c.windowOverrides||{}).some(v=>['xMm','sillMm','widthMm','heightMm'].some(k=>v?.[k]!=null))&&
     <button id="ws-fit" onClick={()=>patch(resetFacadePanePositions(structuredClone(c)))}>Подогнать размеры и положение окон по каркасу</button>}
    <div className="ws-grid"><label>Стойка<select value={axisIndex} onChange={e=>setAxis(Number(e.target.value))}>{c.posts.map((_,i)=><option key={i} value={i}>С{i+1}</option>)}</select></label>
     <Field id="axis" name="Ось от края" value={c.posts[axisIndex]} set={adjustPost} step={10}/>
    </div>
    <input aria-label="Переместить стойку" type="range" min={0} max={wall.width} value={c.posts[axisIndex]} disabled={draft.mirror&&axisIndex*2===c.posts.length-1} onChange={e=>adjustPost(Number(e.target.value))}/>
    </>}
    {disabled.map((key,i)=><button key={key} onClick={()=>panePatch(key,{enabled:true})}>Вернуть окно №{i+1} · {key}</button>)}
    {product&&preview.issues.some(v=>v.key===active.key&&v.target==='pane')&&<button onClick={()=>editProduct(active,{sectionAxis:'vertical',sections:(product.sections.length?product.sections:[sash('fixed',0)]).map(s=>({...s,widthMm:null,ratio:1})),quantity:Math.max(1,Math.round(Number(product.quantity)||1))})}>Выровнять секции по ширине изделия</button>}
    {product&&<><div className="ws-line ws-border" id="ws-pane" tabIndex={-1}><b>{c?('Изделие '+(panes.indexOf(active)+1)+' из '+panes.length):'Створки'}</b>
     {c&&<div className="ws-pills">{[-1,1].map(v=><button key={v} aria-label={v===1?'Следующее изделие':'Предыдущее изделие'} onClick={()=>choose(panes[(panes.indexOf(active)+v+panes.length)%panes.length])}>{v===1?<ChevronRight size={16}/>:<ChevronLeft size={16}/>}</button>)}</div>}
    </div>
    {base&&<details className="ws-pane-settings">
     <summary>Положение окна в пролёте · мм</summary>
     <small>Отступы от исходного окна с учётом монтажного зазора. Стойки и перемычки остаются на месте.</small>
     <div className="ws-grid">
      <Field id="pane-top" name="Отступ сверху" step={10} value={base.y+base.height-active.y-active.height} max={base.y+base.height-active.y-100} set={n=>panePatch(active.key,{heightMm:base.y+base.height-active.y-n})}/>
      <Field id="pane-bottom" name="Отступ снизу" step={10} value={active.y-base.y} max={active.y+active.height-base.y-100} set={n=>panePatch(active.key,{sillMm:base.y+n,heightMm:active.y+active.height-base.y-n})}/>
      <Field id="pane-left" name="Отступ слева" step={10} value={active.x-base.x} max={active.x+active.width-base.x-100} set={n=>panePatch(active.key,{xMm:base.x+n,widthMm:active.x+active.width-base.x-n})}/>
      <Field id="pane-right" name="Отступ справа" step={10} value={base.x+base.width-active.x-active.width} max={base.x+base.width-active.x-100} set={n=>panePatch(active.key,{widthMm:base.x+base.width-active.x-n})}/>
     </div>
     <div className="ws-pills"><button onClick={()=>panePatch(active.key)}>По каркасу</button>
     <button className="ws-delete" disabled={panes.length<=1} onClick={()=>panePatch(active.key,{enabled:false})}>Убрать это окно</button></div>
    </details>}
    <div className="ws-pills">{[1,2,3,4].map(n=><button key={n} aria-pressed={product.sections.length===n} onClick={()=>{
      if(product.sections.length===n)return;
      editProduct(active,{sections:Array.from({length:n},(_,i)=>({...product.sections[i]||sash('fixed',i),widthMm:null,ratio:1}))});selectLeaf(0);
    }}>{n===1?'Без деления':n}</button>)}</div>
    {divisions.length>1&&<>
     <div className="ws-leaf-sizes">{divisions.map((w,i)=><LeafSize key={active.id+i} value={w} index={i} horizontal={product.sectionAxis==='horizontal'} selected={i===section} onSelect={()=>selectLeaf(i)} onCommit={v=>editProduct(active,{sections:setSectionSize(product,i,v)})}/>)}</div>
     <input type="range" aria-label="Доля секции" min="5" max="95" value={Math.round(100*divisions[j]/(divisions[j]+divisions[j+1]))||50} onChange={e=>editProduct(active,{sections:changeSplit(product,j,Number(e.target.value)/100)})}/>
    </>}
    <WindowChoices aria-label="Тип открывания" value={product.sections[section]?.openingMode} onChange={e=>{
     const mode=e.target.value;
     editProduct(active,{sections:product.sections.map((s,i)=>i===section?{...s,...sash(mode,i),ratio:s.ratio,widthMm:s.widthMm}:s)});
    }}>{Object.entries(openingNames).map(([value,label])=><option key={value} value={value} disabled={value.startsWith('door')&&active.y>Math.max(50,c?.clearanceMm||0)}>{label}</option>)}</WindowChoices>
    {product.geometryPriceReview&&<button onClick={()=>advancedCommit(copy=>{confirmWindowPrice(copy,product.id);return copy;})}>Подтвердить цену</button>}
    {c&&<button onClick={repeatSettings}><Copy size={15}/>Скопировать настройки по ряду</button>}
    </>}
    {c&&<details ref={advanced}><summary>Каркас, перемычки и опоры</summary>
      <FacadeParameters focusRequest={request} project={project} config={c} layout={preview.layout||{members:[],windows:[]}} envelope={env} patch={v=>change({config:{...c,...v},mode:(v.fullHeight??c.fullHeight)?'panorama':'facade'})}/>
    </details>}
    {product&&<details open={showAdvanced} onToggle={e=>advance(e.currentTarget.open)}><summary>Комплектация, цена и документы</summary>
      {showAdvanced&&<WindowConfigurator key={active.id} embedded workbench focusOpeningId={active.id} studio={{project:next,commit:advancedCommit,facade:!!c}}/>}
    </details>}
    {preview.warnings.length>0&&<details><summary>Проверить узлы · {preview.warnings.length}</summary>{preview.warnings.map(w=><p key={w}>{w}</p>)}</details>}
    </>}
   </div>
   {!idle&&<footer>
    <div aria-live="polite" className="ws-state">
     {errors.length?<button className="ws-errors" aria-expanded={review} onClick={()=>setReview(!review)}>
       <b>{review?'К настройкам':'Ошибок · '+errors.length+' — показать все'}</b>
       <span>{review?'‹':'›'}</span></button>:
       <><span>{message||(applied?'Применено · изменения в проекте':dirty.current?'Предпросмотр изменений':saved?'Текущие параметры':'Новый вариант · предпросмотр')}</span>
       {!!preview.warnings.length&&<button className="ws-warnings" aria-expanded={review} onClick={()=>setReview(!review)}>{review?'Назад':'Проверить · '+preview.warnings.length}</button>}</>}
    </div>
    <div className="ws-pills">
      <button onClick={()=>{update(original.current);record();dirty.current=false;setApplied(false);notify("");setReview(false);flash();}}>Сбросить правки</button>
      <button className="ws-apply" disabled={errors.length>0||!active} onClick={save}><Check size={16}/>Применить</button>
    </div>
   </footer>}
  </aside>
 </div>;
}
