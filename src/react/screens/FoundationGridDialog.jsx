import {useEffect,useMemo,useRef,useState} from 'react';
import {Grid3X3,Layers3,Rows3,RotateCcw,X,Check,Trash2,Settings2} from 'lucide-react';
import {boundsOf,houseContourPoints} from '../planner/geometry.js';
import {foundationGrid,createFoundationGrid} from '../planner/foundation-editing.js';
import {fieldDraft,fieldGrid,foundationProposal,diagnoseField,editSingleSupport,supportSnap} from '../planner/foundation-layout.js';
import {bindingPackageWidthMm} from '../calculations/foundation-reference.js';
import {calculateFoundation,connectedBinding} from '../calculations/foundation-model.js';
import './foundation-grid.css';
import FoundationDistribution from './FoundationDistribution.jsx';
import PileDimensions from './PileDimensions.jsx';
import {pointId,changeDistance} from '../planner/foundation-distances.js';

const fmt=(n,d=2)=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:d});
const mm=n=>fmt(n*1000,0);
const modes=[['field','Построить',Grid3X3],['binding','Обвязка',Layers3],['grid','Своя сетка',Settings2],['rows','Ряды',Rows3]];
const shapes=[['uniform','Сетка'],['nodes','По стенам'],['contour','Периметр']];
function Field({label,value,min,max,step=1,onChange}){
 return <label className="fw-field">{label}<input type="number" inputMode={step===1?'numeric':'decimal'} step={step} min={min} max={max} value={value??''}
  onChange={e=>onChange(e.target.value===''?'':Number(e.target.value))}/></label>;
}
function Flag({value,onChange,children}){
 return <label className="fw-flag"><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked)}/>{children}</label>;
}

function customGrid(project){
 const {plan}=project;
 if(plan.foundationGrid&&!plan.foundationGrid.automatic)return foundationGrid(plan);
 try{
  const grid=fieldGrid(plan,fieldDraft(project),project.settings.sip.wallThickness);
  const rounded=Object.fromEntries(Object.entries(grid).map(([key,n])=>[key,Math.round(n*1000)/1000]));
  return foundationGrid(plan,{...rounded,enabled:true});
 }catch{return foundationGrid(plan);}
}

const mmNumber=n=>Math.round(n*1000);
function SupportEditor({base,onApply,onBack}){
 const [ghost,preview]=useState(null);
 const [steps,setSteps]=useState([base]), [selected,pick]=useState(null);
 const [adding,add]=useState(false),[snap,toggle]=useState(true),[message,tell]=useState('');
 const [xy,input]=useState({x:'',y:''});
 const snapshot=steps.at(-1), f=snapshot.foundation;
 const blocks=snapshot.settings.pileType==='concreteBlock';
 const choose=point=>{
   pick(point);
   input(point?{x:mmNumber(point.x),y:mmNumber(point.y)}:{x:'',y:''});
   tell('');
 };
 const change=(from,to)=>{
   try{
     const result=editSingleSupport(snapshot,from,to);
     setSteps([...steps,result]);
     choose(to&&!adding?result.foundation.points.find(p=>Math.hypot(p.x-to.x,p.y-to.y)<.015):null);
   }catch(e){tell(e.message);}
 };
 const tap=(point,radius)=>{
   const nearest=f.points.reduce((p,q)=>Math.hypot(q.x-point.x,q.y-point.y)<Math.hypot(p.x-point.x,p.y-point.y)?q:p,{x:Infinity,y:Infinity});
   if(!adding&&Math.hypot(nearest.x-point.x,nearest.y-point.y)<radius){choose(nearest);return;}
   if(!adding&&!selected){tell('Сначала выберите опору или нажмите «Добавить».');return;}
   change(selected,snap?supportSnap(f,point,radius):point);
 };
 const drag=(origin,destination,radius,done)=>{
   if(!destination){preview(null);return;}
   const target=snap?supportSnap(f,destination,radius):destination;
   try{
     const result=editSingleSupport(snapshot,origin,target);
     const moved=result.foundation.points.find(p=>Math.hypot(p.x-target.x,p.y-target.y)<.002);
     if(done){preview(null);setSteps([...steps,result]);choose(moved);}
     else preview({result,moved});
   }catch(error){if(done){preview(null);tell(error.message);}}
 };
 const resize=(measure,value)=>{
   const result=changeDistance(snapshot.plan,snapshot.settings,selection,measure,value);
   if(result.plan===snapshot.plan)return;
   const foundation=calculateFoundation(result.plan,snapshot.settings);
   setSteps([...steps,{...snapshot,plan:result.plan,foundation,checks:diagnoseField(foundation)}]);
   const moved=result.plan.piles.find(p=>p.id===result.selection.id);
   choose(foundation.points.find(p=>pointId(p)===pointId(moved)));
 };
 const point=ghost?.moved||selected;
 const shown=ghost?.result||snapshot;
 const selection=point&&(point.id?{type:'pile',id:point.id}:{type:'derivedPile',id:pointId(point)});
 const invalid=xy.x===''||xy.y==='';
 const {loose,ends}=shown.checks;
 return <>
  <nav>
   <button aria-pressed={!adding} onClick={()=>{add(false);choose(null)}}>Выбрать</button>
   <button aria-pressed={adding} onClick={()=>{add(true);choose(null)}}>＋ Добавить</button>
   <button disabled={!selected} onClick={()=>change(selected,null)}><Trash2/>Убрать</button>
   <button aria-label="Отменить правку свай" disabled={steps.length===1} onClick={()=>{setSteps(steps.slice(0,-1));choose(null)}}><RotateCcw/></button>
  </nav>
  <div className="fw-body fw-support-editor">
   <section className="fw-diagram">
    <strong aria-live="polite">Опоры · {f.totalPiles} шт. {blocks&&' · Блоки '+f.totalBlocks+' шт.'} · Обвязка {fmt(shown.foundation.bindingLength)} м</strong>
    <Diagram {...shown} onTap={tap} selected={point} selection={selection} onDrag={adding?null:drag} onDistance={resize}/>
   </section>
   <section className="fw-options">
    <b>{adding?'Укажите точку для новой опоры':selected?'Нажмите на размер в мм или перетащите опору':'Нажмите на опору, чтобы переместить или убрать её'}</b>
    {(adding||selected)&&<>
     <div className="fw-fields">{['x','y'].map(axis=><Field key={axis} label={axis.toUpperCase()+', мм'} value={xy[axis]} onChange={v=>input({...xy,[axis]:v})}/>)}</div>
     <button disabled={invalid} onClick={()=>change(selected,{x:xy.x/1000,y:xy.y/1000})}>{adding?'Поставить по координатам':'Переместить по координатам'}</button>
    </>}
    <Flag value={snap} onChange={toggle}>Привязка к обвязке, узлам и серединам пролётов</Flag>
    <small>Координаты от начала плана. X растёт вправо, Y вниз. При вводе чисел привязка не применяется.</small>
    {(loose.length+ends.length)>0&&<p className="fw-alert">Вне обвязки — {loose.length}. Концов без опоры — {ends.length}. Проверьте красные отметки.</p>}
    {!blocks&&<small>Автоматическая обвязка следует за опорами. Ручные линии сохраняют своё положение.</small>}
   </section>
  </div>
  {message&&<div className="fw-alert" role="alert">{message}</div>}
  <footer>
   <button onClick={onBack}>Отменить правки</button>
   <button className="fw-apply" onClick={()=>onApply({...snapshot,plan:{...snapshot.plan,showPiles:true,showBinding:true}})}><Check/>Применить схему</button>
  </footer>
 </>;
}

function Diagram({plan,foundation,checks,grid,highlight,settings,onTap,selected,selection,onDrag,onDistance}){
 const dragState=useRef(null),ignoreClick=useRef(false),svgRef=useRef(null);
 const [scale,setScale]=useState(1);
 useEffect(()=>{
   if(!onTap)return;
   const observer=new ResizeObserver(()=>{
     const m=svgRef.current?.getScreenCTM();
     if(m?.a)setScale(1/Math.abs(m.a));
   });
   observer.observe(svgRef.current);
   return ()=>observer.disconnect();
 },[!!onTap]);
 const dragTo=(e,done)=>{
   const d=dragState.current;
   if(!d||d.id!==e.pointerId)return;
   if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5){if(done)dragState.current=null;return;}
   d.moving=true;
   const target={x:d.from.x+(e.clientX-d.x)/d.zoom,y:d.from.y+(e.clientY-d.y)/d.zoom};
   onDrag(d.from,target,9/d.zoom,done);
   if(done){ignoreClick.current=true;dragState.current=null;}
 };
 const house=houseContourPoints(plan);
 const lines=[...foundation.bindingLines,...foundation.platformBindingLines].filter(l=>l.include!==false);
 const pts=foundation.points;
 const box=boundsOf([...house,...pts,...lines.flatMap(l=>[{x:l.x1,y:l.y1},{x:l.x2,y:l.y2}])]);
 const k=Math.min(440/Math.max(.1,box.w),302/Math.max(.1,box.h));
 const X=x=>260+(x-box.x-box.w/2)*k,Y=y=>188+(y-box.y-box.h/2)*k;
 const axes=pts.filter(p=>p.source!=='platform');
 const ab=axes.length?boundsOf(axes):null;
 const segment=(l,i)=><line key={i} x1={X(l.x1)} x2={X(l.x2)} y1={Y(l.y1)} y2={Y(l.y2)}
  stroke={l.group==='platform'?'#b36b22':'#739357'} strokeWidth={Math.max(2,Math.min(k*bindingPackageWidthMm(settings)/1000,7))}/>;
 const gap=Math.min(onTap?6:4.6,Math.max(2,50/Math.sqrt(pts.length||1)));
 return <>
 <svg ref={svgRef} style={onTap?{touchAction:'none'}:undefined}
  onPointerDown={e=>{
   ignoreClick.current=false;
   if(!onDrag||!e.isPrimary||e.button!==0||e.target.closest('.pile-dimensions'))return;
   const m=e.currentTarget.getScreenCTM();
   const loc=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
   const dist=p=>Math.hypot(X(p.x)-loc.x,Y(p.y)-loc.y);
   const from=pts.reduce((a,p)=>!a||dist(p)<dist(a)?p:a,null);
   if(!from||dist(from)*m.a>14)return;
   e.currentTarget.setPointerCapture(e.pointerId);
   dragState.current={from,id:e.pointerId,x:e.clientX,y:e.clientY,zoom:m.a*k};
  }}
  onPointerMove={e=>dragTo(e,false)} onPointerUp={e=>dragTo(e,true)}
  onPointerCancel={()=>{if(dragState.current){dragState.current=null;onDrag(null,null);}}}
  viewBox={onTap?[195-box.w*k/2,123-box.h*k/2,box.w*k+130,box.h*k+130].join(' '):'0 0 520 358'} onClick={onTap?e=>{
    if(ignoreClick.current){ignoreClick.current=false;return;}
    const svg=e.currentTarget,matrix=svg.getScreenCTM();
    if(!matrix)return;
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    onTap({x:box.x+box.w/2+(point.x-260)/k,y:box.y+box.h/2+(point.y-188)/k},14/(k*Math.hypot(matrix.a,matrix.b)));
   }:undefined} role="img" aria-label="Схема опор и обвязки">
   <polygon points={house.map(p=>X(p.x)+','+Y(p.y)).join(' ')} fill="#f1f5ec" stroke="#506359" strokeWidth="1.4"/>
   {grid?.enabled&&<g stroke="#589fc2" strokeDasharray="4 3">
    {Array.from({length:grid.columns+1},(_,i)=><line key={i} x1={X(grid.x+i*grid.width/grid.columns)} x2={X(grid.x+i*grid.width/grid.columns)} y1={Y(grid.y)} y2={Y(grid.y+grid.height)}/>)}
    {Array.from({length:grid.rows+1},(_,i)=><line key={i} y1={Y(grid.y+i*grid.height/grid.rows)} y2={Y(grid.y+i*grid.height/grid.rows)} x1={X(grid.x)} x2={X(grid.x+grid.width)}/>)}
   </g>}
   {lines.map(segment)}
   {highlight&&<line x1={X(highlight.x1)} y1={Y(highlight.y1)} x2={X(highlight.x2)} y2={Y(highlight.y2)} stroke="#268ad8" strokeLinecap="round" strokeWidth={8}/>}
   {pts.map((p,i)=><circle key={i} cx={X(p.x)} cy={Y(p.y)} r={gap} fill={p.source==='platform'?'#ad5b16':'#173f32'} stroke="white" strokeWidth="1"><title>{mm(p.x)} × {mm(p.y)} мм</title></circle>)}
   {[...checks.ends,...checks.loose].map((p,i)=><circle key={i} cx={X(p.x)} cy={Y(p.y)} r={gap+3} stroke="#d23d21" strokeWidth="2" fill="none"/>)}
   {selected&&<circle cx={X(selected.x)} cy={Y(selected.y)} r={gap+6} fill="none" stroke="#197ad2" strokeWidth={3}/>}
   {ab&&!selection&&<g fill="#173f32" fontSize="14" fontWeight="700" textAnchor="middle">
    <text x={X(ab.x+ab.w/2)} y={Y(ab.y)-15}>{mm(ab.w)} мм</text>
    <text transform={'translate('+(X(ab.x)-15)+' '+Y(ab.y+ab.h/2)+') rotate(-90)'}>{mm(ab.h)} мм</text>
   </g>}
   {selection&&<PileDimensions plan={plan} foundation={foundation} selection={selection} project={(x,y)=>({x:X(x),y:Y(y)})} scale={scale} onChange={onDistance}/>}
 </svg>
 <div className="fw-legend"><span>● Опоры</span><span>━ Обвязка</span>{lines.some(l=>l.group==='platform')&&<span>━ Пристройки</span>}<span>Размеры по осям дома</span></div>
 </>;
}

export default function FoundationGridDialog({project,kind,onApply,onClose,onClear,onSelect,initialPair}){
 const ref=useRef(null), {plan,settings:{piles}}=project;
 const [mode,setMode]=useState(kind==='binding'?'binding':'field'),[draft,set]=useState(()=>fieldDraft(project));
 const [editing,setEditing]=useState(false);
 const [distribution,distribute]=useState(initialPair?{initial:initialPair}:null);
 const [keep,setKeep]=useState(true),[existing,setExisting]=useState(false);
 const [manual,edit]=useState(()=>customGrid(project)),[target,setTarget]=useState(kind);
 const [rowId,select]=useState('');
 const update=(key,value)=>set(old=>({...old,[key]:value}));
 const current=useMemo(()=>{
   const foundation=calculateFoundation(plan,piles);
   return {plan,settings:piles,foundation,checks:diagnoseField(foundation),grid:plan.foundationGrid};
 },[plan,piles]);
 useEffect(()=>{
   const el=ref.current;
   el.showModal();
   return ()=>el.close();
 },[]);
 const proposal=useMemo(()=>{
   try{
     if(mode==='rows')return current;
     if(mode==='grid'){
       if(piles.pileType==='slab')throw Error('Для плиты сетка свай не применяется.');
       if(Object.values(manual).includes('') || manual.width<.1 || manual.height<.1 ||
          ![manual.columns,manual.rows].every(v=>Number.isInteger(v)&&v>=1&&v<=30))throw Error('Задайте размеры и от 1 до 30 интервалов.');
       const next={...plan,foundationGrid:manual},settings={...piles};
       createFoundationGrid(next,target,!keep);
       next.foundationGrid.enabled=manual.enabled;
       if(target==='binding')settings.autoSyncBinding=false;
       else if(settings.autoSyncBinding)next.bindingLines=connectedBinding(next,next.pileRows);
       const foundation=calculateFoundation(next,settings);
       return {plan:next,settings,foundation,checks:diagnoseField(foundation),grid:next.foundationGrid};
     }
     if(mode==='field'){
       if(draft.fieldGridMode==='intervals' && draft.autoLayoutMode==='uniform'){
         if(![draft.fieldColumns,draft.fieldRows].every(v=>Number.isInteger(v)&&v>0&&v<=60))throw Error('Введите от 1 до 60 интервалов.');
       }else if(draft.spacing<.5||draft.spacing>6||(draft.autoLayoutMode==='uniform'&&(draft.autoRowSpacing<.5||draft.autoRowSpacing>6)))throw Error('Введите шаг от 0,5 до 6 м.');
     }
     return foundationProposal(project,draft,mode,keep);
   }catch(e){return {error:e.message};}
 },[project,current,mode,draft,manual,keep,target]);
 const shown=existing||proposal.error?current:proposal;
 const {foundation:f,checks}=shown;
 const changeMode=id=>{setMode(id);setExisting(false);setKeep(true);select('');};
 const byCount=draft.fieldGridMode==='intervals';
 const selectRow=target==='binding'?'bindingLine':'pileRow';
 const rows=target==='binding'?plan.bindingLines:plan.pileRows;
 const manualCount=plan.pileRows.filter(r=>!r.auto).length, manualLines=plan.bindingLines.filter(r=>!r.auto).length;
 const width=bindingPackageWidthMm(piles);
 const countable=mode==='field'&&draft.autoLayoutMode==='uniform';
 const action=mode==='binding'?'Построить обвязку':mode==='grid'?'Применить сетку':draft.autoSyncBinding?'Применить поле и обвязку':'Применить только поле';
 const blocks=piles.pileType==='concreteBlock';
 const longRuns=mode==='binding' ? f.bindingLines.filter(l=>l.auto&&l.id?.startsWith('binding-centres-')&&
   Math.hypot(l.x2-l.x1,l.y2-l.y1)>(l.x1===l.x2?draft.autoRowSpacing:draft.spacing)+.001) : [];
 return <dialog className="foundation-workbench" ref={ref} onCancel={onClose} onKeyDown={e=>e.stopPropagation()} aria-label="Сваи и обвязка">
  <header><h2>{distribution?'Равный шаг':'Сваи и обвязка'}</h2><button onClick={onClose} aria-label="Закрыть без изменений"><X/></button></header>
  {distribution?<FoundationDistribution base={distribution.base||current} project={project} initial={distribution.initial}
    onApply={onApply} onBack={()=>initialPair?onClose():distribute(null)}/>:editing?<SupportEditor base={shown} onBack={()=>setEditing(false)} onApply={onApply}/>:<>
  <nav>{modes.map(([id,title,Icon])=><button key={id} aria-pressed={id===mode} onClick={()=>changeMode(id)}><Icon/>{title}</button>)}</nav>
  <div className="fw-body">
   <section className="fw-diagram">
    {mode!=='rows'&&<div className="fw-segments">{['Сейчас','После применения'].map((s,i)=><button key={s} aria-pressed={existing===!i} disabled={i===1&&!!proposal.error} onClick={()=>setExisting(!i)}>{s}</button>)}</div>}
    <Diagram {...shown} highlight={rows.find(r=>r.id===rowId)}/>
    {piles.pileType!=='slab'&&<button className="fw-edit-points" onClick={()=>distribute({base:shown,initial:mode==='rows'&&rowId&&target==='piles'?[{type:'pileRow',id:rowId}]:[]})}>Равный шаг между сваями или рядами</button>}
    {piles.pileType!=='slab'&&mode!=='rows'&&!proposal.error&&<button className="fw-edit-points" onClick={()=>setEditing(true)}><Settings2/>{blocks?'Расставить блоки на схеме':'Расставить сваи на схеме'}</button>}
    <div className="fw-totals" aria-live="polite">{[[blocks?'Опоры / блоки':'Опоры',blocks?f.totalPiles+' / '+f.totalBlocks:f.totalPiles],['Обвязка',fmt(f.bindingLength)+' м'],[f.bindingType==='timber'?'Брус 6 м':'Доска 6 м',f.boardCount+' шт.'],['Закупка',fmt(f.boardVolume,3)+' м³']].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    {longRuns.length>0&&<p className="fw-alert">Длиннее заданного шага — {longRuns.length}. Самый длинный пролёт {fmt(Math.max(...longRuns.map(l=>Math.hypot(l.x2-l.x1,l.y2-l.y1))))} м. Проверьте расположение опор.</p>}
    {checks.ends.length+checks.loose.length>0 && <p className="fw-alert">Проверьте красные отметки. Концов без совпадения с центром опоры — {checks.ends.length}, опор вне линий — {checks.loose.length}.</p>}
   </section>
   <section className="fw-options">
    {!project.services.foundation&&<small>Фундамент отключён в составе расчёта. Схему можно настроить отдельно.</small>}
    {mode==='field'&&<>
     <b>Схема свайного поля</b>
     {plan.pileRows.some(r=>r.auto)&&<small>Автоматические ряды строятся заново. Чтобы оставить сваи на местах, выберите «Обвязка».</small>}
     <div className="fw-segments">{shapes.map(([k,title])=><button key={k} aria-pressed={draft.autoLayoutMode===k} onClick={()=>update('autoLayoutMode',k)}>{title}</button>)}</div>
     {countable&&<div className="fw-segments">
      <button aria-pressed={!byCount} onClick={()=>update('fieldGridMode','spacing')}>По шагу</button>
      <button aria-pressed={byCount} onClick={()=>set({...draft,fieldGridMode:'intervals',fieldColumns:proposal.grid?.columns||4,fieldRows:proposal.grid?.rows||3})}>По интервалам</button>
     </div>}
     <div className="fw-fields">
     {countable&&byCount?['fieldColumns','fieldRows'].map((key,i)=><Field key={key} label={'Интервалы '+(i?'Y':'X')} min={1} max={60} value={draft[key]} onChange={v=>update(key,v)}/>):<>
      <Field label={countable?'Макс. шаг X, м':'Макс. шаг, м'} step={.1} min={.5} max={6} value={draft.spacing} onChange={v=>update('spacing',v)}/>
      {countable&&<Field label="Макс. шаг Y, м" step={.1} min={.5} max={6} value={draft.autoRowSpacing} onChange={v=>update('autoRowSpacing',v)}/>}
     </>}
     </div>
     {countable&&proposal.grid&&<small>Шаг сетки X {mm(proposal.grid.width/proposal.grid.columns)} мм · Y {mm(proposal.grid.height/proposal.grid.rows)} мм</small>}
     {draft.autoLayoutMode==='nodes'&&<Flag value={draft.autoIncludeInteriorWalls} onChange={v=>update('autoIncludeInteriorWalls',v)}>Под внутренними стенами</Flag>}
     <label className="fw-field">Положение крайних свай<select value={draft.layoutReference} onChange={e=>update('layoutReference',e.target.value)}>
      <option value="floorEdges">По внешней грани обвязки</option><option value="wallAxes">По осям стен</option><option value="outer">По краю дома · без отступа</option>
     </select></label>
     <small>Дом {mm(plan.house.w)} × {mm(plan.house.h)} мм · обвязка {width} мм. Отступ оси внутрь {draft.layoutReference==='floorEdges'?width/2:draft.layoutReference==='wallAxes'?project.settings.sip.wallThickness/2:0} мм.</small>
     <Flag value={draft.autoSyncBinding} onChange={v=>update('autoSyncBinding',v)}>Строить обвязку вместе со сваями</Flag>
     {countable&&<Flag value={draft.showFieldGrid} onChange={v=>update('showFieldGrid',v)}>Показать сетку на плане</Flag>}
     {plan.platforms.length>0&&<>
       <Flag value={draft.includePlatforms} onChange={v=>update('includePlatforms',v)}>Учитывать террасы и крыльцо</Flag>
       {draft.includePlatforms&&draft.layoutReference==='floorEdges'&&<Flag value={draft.alignSharedPlatforms} onChange={v=>update('alignSharedPlatforms',v)}>Совместить общие стороны с домом</Flag>}
     </>}
    </>}
    {mode==='binding'&&<>
      <b>Обвязка существующих опор</b>
      <small>Все сваи останутся на местах. Меняются только линии обвязки.</small>
      {!blocks&&<div className="fw-segments">
       <button disabled={!plan.pileRows.length} aria-pressed={!!plan.pileRows.length&&!draft.byPoints} onClick={()=>update('byPoints',false)}>По рядам</button>
       <button aria-pressed={!plan.pileRows.length||!!draft.byPoints} onClick={()=>update('byPoints',true)}>По центрам свай</button>
      </div>}
      <small>{blocks||draft.byPoints||!plan.pileRows.length?'Соединяем соседние опоры по горизонтали и вертикали. После переноса свай повторите построение.':'Линии будут следовать за свайными рядами.'}</small>
    </>}
    {blocks&&mode!=='rows'&&proposal.settings?.autoSyncBinding&&<small>Для блоков обвязка строится автоматически между центрами. Чтобы использовать ручные линии, отключите совместное построение.</small>}
    {['field','binding'].includes(mode)&&!!(manualLines||mode==='field'&&manualCount)&&<>
      <Flag value={keep} onChange={setKeep}>Сохранить ручные {mode==='field'?'ряды и ':''}линии</Flag>
      <small>Ручных рядов — {manualCount}, линий — {manualLines}. Отдельные сваи и исключения сохраняются.</small>
    </>}
    {['grid','rows'].includes(mode)&&<div className="fw-segments">{['piles','binding'].map((id,i)=><button key={id} aria-pressed={target===id} onClick={()=>setTarget(id)}>{i?'Обвязка':'Ряды свай'}</button>)}</div>}
    {mode==='grid'&&<>
      <div className="fw-fields">{[['columns','Интервалы X'],['rows','Интервалы Y'],['x','Начало X, м'],['y','Начало Y, м'],['width','Ширина, м'],['height','Глубина, м']].map(([key,label],i)=>
       <Field key={key} value={manual[key]} label={label} min={i<2?1:i>3?.1:undefined} max={i<2?30:undefined} step={i<2?1:.001} onChange={v=>edit({...manual,[key]:v})}/>)}</div>
      <Flag value={manual.enabled} onChange={v=>edit({...manual,enabled:v})}>Показать сетку на плане</Flag>
      <Flag value={!keep} onChange={v=>setKeep(!v)}>Заменить существующие {target==='piles'?'ряды':'линии'}</Flag>
      <small>Своя сетка задаётся в координатах плана. Отдельные опоры останутся. {target==='piles'&&piles.autoSyncBinding?'Обвязка пройдёт вдоль рядов. Для соединения поперёк выберите затем «Обвязка» → «По центрам свай».':''}</small>
    </>}
    {mode==='rows'&&<>
      <b>Выберите участок для правки</b>
      <small>Нажмите на ряд, затем откройте его на плане. Стрелки сдвигают ряд на 100 мм, с Shift — на 500 мм.</small>
      <div className="fw-rows">{rows.map((r,i)=><button key={r.id} aria-pressed={rowId===r.id} onClick={()=>select(r.id)}>
       <strong>{i+1}. {r.name||'Участок'}</strong><small>{mm(Math.hypot(r.x2-r.x1,r.y2-r.y1))} мм · {r.auto?'авто':'вручную'}</small>
      </button>)}</div>
      {!rows.length&&<small>Пока нет участков. Откройте «Построить».</small>}
    </>}
    {mode!=='rows'&&<small>Схема показывает геометрию. Нагрузки и несущую способность основания проверяют отдельно.</small>}
   </section>
  </div>
  {proposal.error&&<div role="alert" className="fw-alert">{proposal.error}</div>}
  <footer>
   <button className="fw-delete" aria-label="Очистить основание" title="Очистить основание" onClick={onClear}><Trash2/></button>
   <button title="Сбросить настройки предпросмотра" aria-label="Сбросить настройки предпросмотра" onClick={()=>{set(fieldDraft(project));edit(customGrid(project));changeMode('field')}}><RotateCcw/></button>
   <button onClick={onClose}>Отмена</button>
   {mode==='rows'?<button className="fw-apply" disabled={!rowId} onClick={()=>onSelect({type:selectRow,id:rowId})}>На плане</button>:
    <button className="fw-apply" disabled={!!proposal.error||existing} onClick={()=>onApply(proposal)}><Check/>{action}</button>}
  </footer>
  </>}
 </dialog>;
}
