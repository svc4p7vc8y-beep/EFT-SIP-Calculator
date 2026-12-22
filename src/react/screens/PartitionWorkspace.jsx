import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Check,Columns2,Construction,Focus,Grid2x2,Layers3,Minus,MousePointer2,Move,PanelTop,Plus,Redo2,Ruler,SlidersHorizontal,Undo2,X,Scan,Magnet,House,MessageSquareText,AlignCenterHorizontal,Settings2} from 'lucide-react';
import {partitionOverlays} from '../planner/partition-overlays.js';
import {editPartitions,partitionSections,preparePartitions,lineDistance,axisMatch,junctionSection,holeAt,snapPoint} from '../planner/partition-workspace.js';
import {wallClearances} from '../planner/partition-editing.js';
import {PARTITION_BOARD_PROFILES} from '../data/partition-profiles.js';
import './partition-workspace.css';
import ExteriorWallDesk from './ExteriorWallDesk.jsx';

const fmt=v=>Math.round(v).toLocaleString('ru-RU')+' мм';
const profileName=w=>w.partitionType==='sip'?'SIP '+w.sipThickness:(w.bearing?w.bearingProfile:w.frameProfile)?.replace('x','×');
const config=[
  ['roof','Крыша',House,'#2564a6'],['purlins','Прогоны',Columns2,'#6743ad'],['rafters','Стропила',Construction,'#31658b'],
  ['base','Обвязка',Layers3,'#a74e0e'],['piles','Сваи',Grid2x2,'#854516'],['dims','Размеры',Ruler],['labels','Подписи',MessageSquareText]
];
const defaultPen={partitionType:'frame',frameProfile:'50x100',bearing:false,bearingProfile:'50x150'};
const normal=s=>Math.abs(s.ux)>.999?'y':Math.abs(s.uy)>.999?'x':'n';
function arrow(s,n){
  if(normal(s)==='n')return n<0?'А':'Б';
  return normal(s)==='x'?(s.uy*n>0?'←':'→'):(s.ux*n>0?'↓':'↑');
}
const dist=(s,n)=>n?(arrow(s,n)+' '+fmt(Math.abs(n))):'0 мм';
function nearest(items,p){
  return items.reduce((best,s)=>!best||lineDistance(s.line,p)<lineDistance(best.line,p)?s:best,null);
}
const translate=(p,s,mm)=>({x:p.x-s.uy*mm/1000,y:p.y+s.ux*mm/1000});
const aligned=(a,b)=>Math.abs(a.ux*b.ux+a.uy*b.uy)>.999999;
function drawEnd(a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  if(Math.abs(dx)<Math.abs(dy)*.055)return {...b,x:a.x};
  if(Math.abs(dy)<Math.abs(dx)*.055)return {...b,y:a.y};
  return b;
}

function Overlay({desk,p,unit}){
  const {refs,layers,opacity,sections,ids,ghost,origin,drag}=desk;
  const screen=q=>p(q.x,q.y);
  const pts=points=>points.map(q=>{const v=screen(q);return v.x+','+v.y}).join(' ');
  const path=(a,b)=>'M'+pts([a,b]);
  const lines=list=>list.map(v=>path({x:v.x1,y:v.y1},{x:v.x2,y:v.y2})).join(' ');
  const visible=sections.filter(s=>ids.includes(s.id)||s.host.bearing);
  return <g className="pd-overlay" pointerEvents="none" fill="none">
    <g opacity={opacity/100} strokeLinejoin="round">
      {layers.roof&&refs.roof.map((face,i)=><polygon key={i} points={pts(face)} stroke="#1b65ac" strokeDasharray={6*unit+' '+3*unit} strokeWidth={1.5*unit} fill="#246fa4" fillOpacity=".06"/>)}
      {layers.rafters&&<path d={lines(refs.rafters)} stroke="#276998" strokeWidth={1.5*unit}/>}
      {layers.purlins&&<path d={lines(refs.purlins)} stroke="#6632be" strokeWidth={3*unit}/>}
      {layers.base&&<path d={lines(refs.base)} stroke="#b6560a" strokeWidth={1.8*unit} strokeDasharray={7*unit+' '+5*unit}/>}
      {layers.piles&&refs.piles.map((q,i)=><circle key={i} cx={screen(q).x} cy={screen(q).y} r={3.6*unit} stroke="#8f490c" strokeWidth={1.6*unit} fill="#fff5da"/>)}
    </g>
    {visible.map(s=><g key={s.id} data-section={s.name}>
      {s.spans.map(([a,b],i)=><g key={i}>
        {s.host.bearing&&<><path d={path(a,b)} stroke="#155396" strokeWidth={7*unit}/><path d={path(a,b)} stroke="#fff" strokeWidth={3*unit}/></>}
        {ids.includes(s.id)&&<>
          <path d={path(a,b)} stroke="#088154" strokeWidth={(s.host.bearing?3:5)*unit}/>
          {[a,b].map((q,j)=><circle key={j} cx={screen(q).x} cy={screen(q).y} r={3.8*unit} stroke="#076d42" strokeWidth={1.8*unit} fill="white"/>)}
          {drag&&aligned(s,drag.first)&&<path d={path(translate(a,s,drag.mm*Math.sign(s.ux*drag.first.ux+s.uy*drag.first.uy)),translate(b,s,drag.mm*Math.sign(s.ux*drag.first.ux+s.uy*drag.first.uy)))} stroke="#087344" strokeDasharray={7*unit+' '+3*unit} strokeWidth={5*unit}/>}
        </>}
      </g>)}
    </g>)}
    {layers.purlins&&refs.nodes.map((q,i)=><g key={i} transform={'translate('+pts([q])+') scale('+unit+')'}><circle r="10" stroke="#6932b1" fill="#fff" strokeWidth="1.5"/><path stroke="#6332a9" strokeWidth="2" d="M-5 -4H5 M0 -4V5"/></g>)}
    {origin&&<circle cx={screen(origin).x} cy={screen(origin).y} r={5*unit} stroke="#066643" fill="white" strokeWidth={2*unit}/>}
    {ghost&&origin&&<path d={path(origin,ghost)} stroke="#078858" strokeWidth={4*unit} strokeDasharray={8*unit+' '+2*unit}/>}
  </g>;
}

function Action({name,icon:Icon,onClick,pressed,children,...rest}){
  return <button type="button" aria-label={name} title={name} aria-pressed={pressed} onClick={onClick} {...rest}>{Icon&&<Icon aria-hidden="true"/>}{children}</button>;
}
function Strip({children,label}){
  return <div className="pd-strip" role="group" aria-label={label}>{children}</div>;
}

export default function PartitionWorkspace(props){
  const [outside,setOutside]=useState(false);
  return outside?<ExteriorWallDesk {...props} onBack={()=>setOutside(false)}/>:<InteriorDesk {...props} onOutside={()=>setOutside(true)}/>;
}
function InteriorDesk({project,plan,calculation,initialPoint,api,onSave,onExit,onMore,onOutside,history,fit,zoom,onZoom,children}){
  const sip=project.settings.sip;
  const setup=useMemo(()=>{
    try{return {base:preparePartitions(plan)}}catch(error){return {error:error.message}}
  },[plan]);
  const references=useMemo(()=>{
    try{return partitionOverlays(project,calculation)}catch(error){
      return {error:error.message,piles:[],base:[],purlins:[],nodes:[],roof:[],rafters:[]}
    }
  },[project,calculation]);
  const [layers,setLayers]=useState({roof:true,purlins:true,base:true,piles:false,rafters:false,dims:true,labels:true});
  const [opacity,setOpacity]=useState(68),[mode,setMode]=useState('pick'),[panel,setPanel]=useState('');
  const [draft,setDraft]=useState(null),[notice,setNotice]=useState(''),[pen,setPen]=useState(defaultPen);
  const [origin,setOrigin]=useState(null),[ghost,setGhost]=useState(null),[drag,setDrag]=useState(null);
  const [node,setNode]=useState(null),pointer=useRef(null);
  const dirty=!!draft,base=setup.base||plan;
  const current=draft?.plan||base;
  const sections=useMemo(()=>partitionSections(current),[current]);
  const [selection,setSelection]=useState(()=>{
    const hit=initialPoint&&nearest(sections,initialPoint);
    return hit&&lineDistance(hit.line,initialPoint)<.5?[hit.id]:[];
  });
  const chosen=selection.map(id=>sections.find(s=>s.id===id)).filter(Boolean);
  const ids=chosen.map(s=>s.id),first=chosen[0],draw=mode==='draw';
  const signature=useMemo(()=>JSON.stringify(plan),[plan]);
  const [steps,setSteps]=useState({past:[],future:[]});
  const localRedo=steps.future.length>0&&steps.future[0].draft?.signature===signature;
  const stale=dirty&&draft.signature!==signature;
  const effective=w=>({...w,partitionType:w.partitionType||sip.partitionType,
    sipThickness:w.sipThickness||sip.partitionThickness,frameProfile:w.frameProfile||sip.partitionFrameSection,
    bearingProfile:w.bearingProfile||w.frameProfile||sip.partitionFrameSection});
  const specs=draw?[pen]:chosen.map(s=>effective(s.host));
  const profile=specs.length&&specs.every(t=>profileName(t)===profileName(specs[0]))?profileName(specs[0]):'Разные';
  const bearing=specs.length>0&&specs.every(t=>t.bearing),multi=chosen.length>1;
  const parallelCount=chosen.filter(s=>aligned(s,first)).length;
  const gaps=first&&!multi?wallClearances(current,first.line):[];
  const top=first&&layers.purlins&&axisMatch(first,references.purlins);
  const bottom=first&&layers.base&&axisMatch(first,references.base);
  const axes=[layers.purlins?references.purlins:[],layers.base?references.base:[]].flat();
  const hole=first&&node&&layers.purlins&&holeAt(first,node);
  const stop=()=>{pointer.current=null;setGhost(null);setDrag(null)};
  function reset(){
    stop();setDraft(null);setNotice('');setOrigin(null);setPanel('');setNode(null);
    setSteps({past:[],future:[]});
  }
  function mayLeave(){
    return !dirty||window.confirm('Изменения перегородок ещё не применены. Выйти без них?');
  }
  function exit(){if(mayLeave())onExit()}
  const snapshot=()=>({draft,selection:ids});
  function restore(step){
    stop();setDraft(step.draft);setSelection(step.selection);setNotice('');setOrigin(null);setPanel('');setNode(null);setMode('pick');
  }
  function undo(){
    if(origin){setOrigin(null);setGhost(null)}
    else if(dirty&&!stale&&steps.past.length){
      restore(steps.past.at(-1));
      setSteps({past:steps.past.slice(0,-1),future:[snapshot(),...steps.future]});
    }else if(dirty)reset();
    else {reset();setSelection([]);history.undo()}
  }
  function redo(){
    if(localRedo&&!stale){
      restore(steps.future[0]);
      setSteps({past:[...steps.past,snapshot()],future:steps.future.slice(1)});
    }else if(!dirty&&!origin)history.redo();
  }
  function apply(){
    if(!draft||stale||setup.error)return;
    if(plan.layoutMode!=='walls'&&!window.confirm('Перейти от комнат к построению стенами и применить правки? Комнат было '+plan.rooms.length+', станет '+current.rooms.length+'. Исходная планировка сохранится в резерве. Смета и раскрой пересчитаются.'))return;
    onSave(current);reset();
  }
  useEffect(()=>{
    api.current={mayLeave};
    const key=e=>{
      if(e.target.closest?.('input,textarea,select,dialog,[contenteditable=true]'))return;
      if(e.key==='Escape'){
        if(panel)setPanel('');else if(origin||dirty)reset();else onExit();
      }else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        if(e.shiftKey)redo();else undo()
      }else return;
      e.preventDefault();e.stopPropagation();
    };
    window.addEventListener('keydown',key,true);
    return ()=>{api.current=null;window.removeEventListener('keydown',key,true)};
  });
  function act(change,keys=ids){
    if(stale||setup.error)return;
    try{
      const result=editPartitions(current,keys,{...change,defaultType:sip.partitionType});
      setSteps({past:[...steps.past.slice(-19),snapshot()],future:[]});
      setDraft({...result,signature});setSelection(result.ids);setNotice('');setPanel('');
      if(change.add){setMode('pick');setOrigin(null);setGhost(null)}
    }catch(error){setNotice(error.message)}
  }
  function choose(s,group=false,all=false,mark=null){
    setPanel('');setNotice('');setNode(mark);
    if(!s){setSelection([]);return}
    const keys=all?sections.filter(v=>v.group===s.group).map(v=>v.id):[s.id];
    setSelection(!group?keys:ids.includes(s.id)?ids.filter(k=>!keys.includes(k)):[...keys,...ids]);
  }
  function setTool(name){
    stop();setMode(mode===name?'pick':name);setOrigin(null);setNotice('');setPanel('');setNode(null);
    if(name==='draw')setSelection([]);
  }
  function selectNode(q){setMode('pick');choose(junctionSection(q,sections),false,false,q)}
  const lastTap=useRef(null);
  function down(e,p,tolerance){
    const hit=nearest(sections,p);
    const section=hit&&lineDistance(hit.line,p)<=tolerance?hit:null;
    const target=layers.purlins&&references.nodes.find(q=>Math.hypot(p.x-q.x,p.y-q.y)<tolerance*1.35);
    const a=draw?snapPoint(p,current,axes,Math.min(.18,tolerance)):p;
    pointer.current={p,a,x:e.clientX,y:e.clientY,id:e.pointerId,section,target,group:e.shiftKey||mode==='group',tolerance};
    return !!(section||draw||target);
  }
  function movement(m,p){
    const s=m.section;
    let mm=Math.round(((p.y-m.p.y)*s.ux-(p.x-m.p.x)*s.uy)*100)*10;
    const candidate=axisMatch({...s,line:{...s.line,x1:s.line.x1-s.uy*mm/1000,x2:s.line.x2-s.uy*mm/1000,y1:s.line.y1+s.ux*mm/1000,y2:s.line.y2+s.ux*mm/1000}},axes);
    if(candidate&&Math.abs(candidate.delta)<Math.min(85,m.tolerance*700))mm+=candidate.delta;
    return {first:s,mm};
  }
  function track(e,p){
    const m=pointer.current;
    if(!m||m.id!==e.pointerId)return false;
    const moved=Math.hypot(e.clientX-m.x,e.clientY-m.y)>5;
    if(!moved&&!m.moved)return !!(m.section||draw||m.target);
    m.moved=true;
    if(draw){
      if(!origin)setOrigin(m.a);
      setGhost(drawEnd(origin||m.a,snapPoint(p,current,axes,Math.min(.18,m.tolerance))));
    }else if(m.section&&!m.target){
      if(!m.keys){
        m.keys=ids.includes(m.section.id)||m.group?[m.section.id,...ids.filter(k=>k!==m.section.id)]:[m.section.id];
        setSelection(m.keys);setNode(null);setPanel('');setNotice('');
      }
      setDrag(movement(m,p));
    }
    return !!(m.section||draw||m.target);
  }
  function up(e,p){
    const m=pointer.current;
    if(!m||m.id!==e.pointerId)return;
    stop();
    if(draw){
      const a=origin||(m.moved?m.a:null);
      if(!a){setOrigin(m.a);return}
      const b=drawEnd(a,snapPoint(p,current,axes,Math.min(.18,m.tolerance)));
      act({add:{...pen,x1:a.x,y1:a.y,x2:b.x,y2:b.y}});return;
    }
    if(m.moved){
      if(m.keys){const {mm}=movement(m,p);if(mm)act({mm},m.keys)}
      return;
    }
    if(m.target){selectNode(m.target);return}
    const now=Date.now(),twice=m.section&&!m.group&&lastTap.current?.id===m.section.id&&now-lastTap.current.time<340;
    lastTap.current=twice?null:{id:m.section?.id,time:now};
    choose(m.section,m.group,twice);
  }
  const desk={refs:references,layers,opacity,sections,ids,origin,ghost,drag};
  const shown=useMemo(()=>({...current,showLabels:layers.labels,showDimensions:layers.dims,showPlan:true}),[current,layers.labels,layers.dims]);
  const layer={down,track,up,cancel:stop,render:(p,unit)=><Overlay desk={desk} p={p} unit={unit}/>};
  const toggle=name=>{setPanel(panel===name?'':name);setNotice('')};
  function specify(change){
    if(!draw){act(change);return}
    if(change.bearing!=null)setPen({...pen,bearing:change.bearing,...(pen.partitionType==='sip'?{}:{frameProfile:'50x100',bearingProfile:'50x150'})});
    if(change.profile)setPen({...pen,partitionType:'frame',frameProfile:change.profile,bearingProfile:change.profile});
    if(change.sip)setPen({...pen,partitionType:'sip',sipThickness:change.sip});
    setPanel('');
  }
  const delta=drag?.mm||0;
  const clear=panel.startsWith('gap')?Number(panel.at(-1)):null;
  const shifted=first&&normal(first);
  const sign=shifted==='x'&&first.uy>0||shifted==='y'&&first.ux<0?-1:1;
  const error=stale?'План изменён. Отмените предпросмотр и повторите выбор.':notice||setup.error||references.error;
  const extra=hole?'Под Т-узлом по проекции проём '+fmt(hole.width*1000)+'. Проверьте опирание.':
    node||bearing?'Опирание и сечение требуют проверки по проекту.':multi&&parallelCount<ids.length?'Сдвиг параллельных участков · '+parallelCount+' из '+ids.length:'';
  return <>
    <div className="pd-head">
      <Strip label="Слои перегородок">
        {config.map(([key,label,Icon,tone])=><Action key={key} name={label} icon={Icon} disabled={references[key]?.length===0}
          style={{'--tone':tone}} pressed={layers[key]&&references[key]?.length!==0} data-pd-layer={key} onClick={()=>setLayers({...layers,[key]:!layers[key]})}><span>{label}</span></Action>)}
        <label className="pd-opacity"><input type="range" min="10" max="100" step="1" value={opacity} aria-label="Видимость наложенных слоёв" onChange={e=>setOpacity(+e.target.value)}/>{opacity}%</label>
      </Strip>
      <div className="pd-actions">
        <Strip label="Редактирование перегородок">
          <Action name="Выбор участка" icon={MousePointer2} pressed={mode==='pick'} onClick={()=>setTool('pick')}/>
          <Action name="Групповой выбор" icon={Scan} pressed={mode==='group'} onClick={()=>setTool('group')}>Группа</Action>
          <Action name="Новая линия" icon={Plus} pressed={draw} onClick={()=>setTool('draw')}>Линия</Action>
          <Action name="Наружные стены" icon={House} disabled={plan.house.contourDefined===false} onClick={()=>{if(mayLeave())onOutside()}}>Стены</Action>
          <Action name="Вписать план" icon={Focus} onClick={fit}/>
          <Action name="Уменьшить" icon={Minus} onClick={()=>onZoom(Math.max(35,zoom-25))}/>
          <Action name="Увеличить" icon={Plus} onClick={()=>onZoom(Math.min(2000,zoom+25))}/>
          <Action name="Отменить" icon={Undo2} disabled={!history.canUndo&&!origin&&!dirty} onClick={undo}/>
          <Action name="Повторить" icon={Redo2} disabled={!!origin||(!localRedo&&(!history.canRedo||dirty))} onClick={redo}/>
          <Action name="Расширенные настройки" icon={Settings2} disabled={dirty} onClick={()=>onMore(!draw&&first?.host.id)}>Настройки</Action>
        </Strip>
        <Action name="Выйти из перегородок" icon={X} onClick={exit}>Закрыть</Action>
      </div>
    </div>
    {children(shown,layer)}
    <div className="pd-foot">
      <div className="pd-actions">
        <Strip label="Действия с участком">
          {!draw&&<select value={first?.id||''} aria-label="Участок перегородки" onChange={e=>choose(sections.find(s=>s.id===e.target.value),mode==='group')}>
            <option value="">Перегородки</option>{sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>}
          {multi&&<b>×{ids.length}</b>}
          {first&&<Action name="Сдвиг" icon={Move} pressed={panel==='move'} onClick={()=>toggle('move')}>Сдвиг</Action>}
          {(first||draw)&&<>
            <Action name="Несущая" icon={PanelTop} pressed={bearing} onClick={()=>specify({bearing:!bearing})}>Несущая</Action>
            <Action name="Сечение" icon={SlidersHorizontal} pressed={panel==='profile'} onClick={()=>toggle('profile')}>{profile}</Action>
          </>}
          {first&&<Action name="Вся перегородка" icon={AlignCenterHorizontal} onClick={()=>choose(first,false,true)}>Вся линия</Action>}
          {first&&<Action name="Снять выделение" icon={X} onClick={()=>choose(null)}/>}
          {draw&&<strong>{origin?'Укажите конец':'Укажите начало'}</strong>}
        </Strip>
        {(dirty||origin)&&<div className="pd-commit">
          <Action name="Отменить предпросмотр" icon={X} onClick={reset}/>
          {dirty&&<Action name="Применить" icon={Check} className="pd-save" disabled={stale} onClick={apply}>Применить</Action>}
        </div>}
      </div>
      {panel==='profile'&&<Strip label="Материал перегородки">
        {PARTITION_BOARD_PROFILES.map(({id})=><Action key={id} name={id.replace('x','×')} pressed={profile===id.replace('x','×')} onClick={()=>specify({profile:id})}>{id.replace('x','×')}</Action>)}
        {[124,174,224].map(n=><Action key={n} name={'SIP '+n} pressed={profile==='SIP '+n} onClick={()=>specify({sip:n})}>SIP {n}</Action>)}
      </Strip>}
      {first&&(panel==='move'||clear!=null)&&<form className="pd-number" key={panel+first.id} onSubmit={e=>{
        e.preventDefault();
        const value=e.currentTarget.elements.mm.valueAsNumber;
        const direction=e.nativeEvent.submitter?.value==='minus'?-1:1;
        act({mm:clear==null?direction*value*sign:(gaps[clear]-value)*(clear?1:-1)});
      }}>
        <label>{clear==null?'Сдвиг':'В свету'} <input name="mm" aria-label="Миллиметры" defaultValue={clear==null?100:gaps[clear]} type="number" inputMode="numeric" min="1" max="99999" required/> мм</label>
        {clear==null&&<button value="minus" aria-label="Сдвинуть назад">{arrow(first,-sign)}</button>}
        <button value="plus" aria-label={clear==null?'Сдвинуть вперёд':'Установить расстояние'}>{clear==null?arrow(first,sign):'Показать'}</button>
        <Action name="Закрыть ввод" icon={X} onClick={()=>setPanel('')}/>
      </form>}
      <Strip label="Привязки и размеры">
        {first&&<>
          <b>{multi?ids.length+' уч. · ':''}{fmt(chosen.reduce((sum,s)=>sum+(s.b-s.a)*1000,0))}{delta?' · '+dist(first,delta):''}</b>
          {[[top,'Прогон','#6743ad'],[bottom,'Обвязка','#a74e0e']].map(([a,label,tone])=>a&&
            <Action key={label} name={label+' · '+a.name} style={{'--tone':tone}} className="pd-axis" icon={Magnet} disabled={!a.delta} onClick={()=>act({mm:a.delta})}>
              {a.name} · {dist(first,a.delta-delta)}{a.delta?' · К оси':''}
            </Action>)}
          {layers.dims&&gaps.map((g,i)=>g>0&&<Action key={i} name={'Размер '+(i?'Б':'А')} pressed={clear===i} onClick={()=>toggle('gap'+i)}>{arrow(first,i?1:-1)} {fmt(g+(i?-delta:delta))}</Action>)}
        </>}
        {layers.purlins&&references.nodes.map((q,i)=><Action key={i} name={'Проверить Т-узел '+(i+1)} pressed={node===q} onClick={()=>selectNode(q)}>Т-узел {i+1}</Action>)}
        {!first&&!draw&&<small>Выберите участок · Shift или «Группа» для нескольких</small>}
        {draw&&ghost&&origin&&<b>{fmt(1000*Math.hypot(origin.x-ghost.x,origin.y-ghost.y))}</b>}
      </Strip>
      {(error||extra||dirty)&&<div className="pd-note" role={error?'alert':'status'}>{error||[dirty?'Предпросмотр · '+(plan.layoutMode==='walls'?'до применения':'переход к планировке стенами'):'',extra].filter(Boolean).join(' · ')}</div>}
    </div>
  </>;
}
