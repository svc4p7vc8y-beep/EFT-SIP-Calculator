import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Trash2,PencilLine,Check,Columns2,Construction,Focus,Grid2x2,Layers3,Minus,MousePointer2,Move,PanelTop,Plus,Redo2,Ruler,SlidersHorizontal,Undo2,X,Scan,Magnet,House,MessageSquareText,AlignCenterHorizontal,Settings2} from 'lucide-react';
import {partitionOverlays} from '../planner/partition-overlays.js';
import {editPartitions,partitionSections,preparePartitions,partitionRepairNote,lineDistance,axisMatch,junctionSection,holeAt} from '../planner/partition-workspace.js';
import {partitionTargets,resolvePartitionPoint,partitionDrag,freePartitionEnds} from '../planner/partition-snapping.js';
import {sketchWalls,straightEnd} from '../planner/partition-sketch.js';
import {planKeyboardCommand} from '../planner/interactions.js';
import {roleProfile} from '../planner/partition-boards.js';
import {clearanceGuides,clearanceSpans,sectionSpans,draftDepth,lineWithProfile} from '../planner/partition-editing.js';
import {dimensionLayout} from './PartitionDimensions.jsx';
import {PARTITION_BOARD_PROFILES} from '../data/partition-profiles.js';
import './partition-workspace.css';
import ExteriorWallDesk from './ExteriorWallDesk.jsx';

const fmt=v=>Math.round(v).toLocaleString('ru-RU')+' мм';
const profileName=w=>w.partitionType==='sip'?'SIP '+w.sipThickness:(w.bearing?w.bearingProfile:w.frameProfile)?.replace('x','×');
const config=[
  ['roof','Крыша',House,'#2564a6'],['purlins','Прогоны',Columns2,'#6743ad'],['rafters','Стропила',Construction,'#31658b'],
  ['base','Обвязка',Layers3,'#a74e0e'],['piles','Сваи',Grid2x2,'#854516'],['dims','Размеры',Ruler],['labels','Подписи',MessageSquareText]
];
const defaultPen=profile=>({partitionType:'frame',frameProfile:roleProfile(profile,false),bearing:false,bearingProfile:roleProfile(profile,true)});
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
function Overlay({desk,p,unit}){
  const {refs,layers,opacity,sections,ids,ghost,origin,drag,snap}=desk;
  const screen=q=>p(q.x,q.y);
  const pts=points=>points.map(q=>{const v=screen(q);return v.x+','+v.y}).join(' ');
  const path=(a,b)=>'M'+pts([a,b]);
  const lines=list=>list.map(v=>path({x:v.x1,y:v.y1},{x:v.x2,y:v.y2})).join(' ');
  const visible=sections;
  return <g className="pd-overlay" pointerEvents="none" fill="none">
    <g opacity={opacity/100} strokeLinejoin="round">
      {layers.roof&&refs.roof.map((face,i)=><polygon key={i} points={pts(face)} stroke="#1b65ac" strokeDasharray={6*unit+' '+3*unit} strokeWidth={1.5*unit} fill="#246fa4" fillOpacity=".06"/>)}
      {layers.rafters&&<path d={lines(refs.rafters)} stroke="#276998" strokeWidth={1.5*unit}/>}
      {layers.purlins&&<path d={lines(refs.purlins)} stroke="#6632be" strokeWidth={3*unit}/>}
      {layers.base&&<path d={lines(refs.base)} stroke="#b6560a" strokeWidth={1.8*unit} strokeDasharray={7*unit+' '+5*unit}/>}
      {layers.piles&&refs.piles.map((q,i)=><circle key={i} cx={screen(q).x} cy={screen(q).y} r={3.6*unit} stroke="#8f490c" strokeWidth={1.6*unit} fill="#fff5da"/>)}
    </g>
    {visible.map(s=><g key={s.id} data-section={s.name} data-selected={ids.includes(s.id)}>
      {s.spans.map(([a,b],i)=><g key={i}>
        {!s.host.bearing&&<path d={path(a,b)} stroke={desk.hovered===s.id?'#0c8658':'#354c43'} strokeWidth={(desk.hovered===s.id?5:2.4)*unit}/>}
        {s.host.bearing&&<><path d={path(a,b)} stroke="#155396" strokeWidth={7*unit}/><path d={path(a,b)} stroke="#fff" strokeWidth={3*unit}/></>}
        {ids.includes(s.id)&&<>
          <path d={path(a,b)} stroke="#088154" strokeWidth={(s.host.bearing?3:5)*unit}/>
          {[a,b].map((q,j)=><circle key={j} cx={screen(q).x} cy={screen(q).y} r={3.8*unit} stroke="#076d42" strokeWidth={1.8*unit} fill="white"/>)}
          {drag&&aligned(s,drag.first)&&<path d={path(translate(a,s,drag.mm*Math.sign(s.ux*drag.first.ux+s.uy*drag.first.uy)),translate(b,s,drag.mm*Math.sign(s.ux*drag.first.ux+s.uy*drag.first.uy)))} stroke="#087344" strokeDasharray={7*unit+' '+3*unit} strokeWidth={5*unit}/>}
        </>}
      </g>)}
    </g>)}
    {layers.purlins&&refs.nodes.map((q,i)=><g key={i} transform={'translate('+pts([q])+') scale('+unit+')'}><circle r="10" stroke="#6932b1" fill="#fff" strokeWidth="1.5"/><path stroke="#6332a9" strokeWidth="2" d="M-5 -4H5 M0 -4V5"/></g>)}
    {desk.trace.length>1&&<polyline data-pd-trace="" points={pts(desk.trace)} stroke="#087552" strokeWidth={3*unit} strokeLinejoin="round" strokeLinecap="round"/>}
    {desk.handles.map(q=><g key={q.index} data-pd-end={q.index} transform={'translate('+pts([q])+') scale('+unit+')'}>
      <circle r="8" fill="#08734c" stroke="white" strokeWidth="2"/>
      <circle r="2.5" fill="white"/>
    </g>)}
    {origin&&<circle cx={screen(origin).x} cy={screen(origin).y} r={5*unit} stroke="#066643" fill="white" strokeWidth={2*unit}/>}
    {ghost&&origin&&<path data-pd-straight={desk.sketch?'':undefined} d={path(origin,ghost)} stroke="#078858" strokeLinecap="round" strokeWidth={4*unit} strokeDasharray={desk.sketch?undefined:8*unit+' '+2*unit}/>}
    {snap && <g data-partition-snap={snap.label} data-x={snap.point.x} data-y={snap.point.y}>
      {snap.guide&&<path d={path(snap.guide.a,snap.guide.b)} stroke="#087552" strokeWidth={2*unit} strokeDasharray={5*unit+' '+3*unit}/>}
      <g transform={'translate('+pts([snap.point])+') scale('+unit+')'}>
        <circle r="10" stroke="white" strokeWidth="5"/>
        <circle r="10" stroke="#006a48" strokeWidth="2.5" fill="#dbffeb"/>
        <path d="M-6 0H6M0 -6V6" stroke="#00593b" strokeWidth="2"/>
      </g>
    </g>}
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
function InteriorDesk({project,plan,calculation,initialPoint,initialSketch,onSketch,api,onDirty,onSave,onExit,onMore,onOutside,history,fit,zoom,onZoom,children}){
  const sip=project.settings.sip;
  const setup=useMemo(()=>{
    try{return {base:preparePartitions(plan)}}catch(error){return {error:error.message}}
  },[plan]);
  const references=useMemo(()=>{
    try{return partitionOverlays(project,calculation)}catch(error){
      return {error:error.message,piles:[],base:[],purlins:[],nodes:[],roof:[],rafters:[]}
    }
  },[project,calculation]);
  const [layers,setLayers]=useState(()=>({roof:!!plan.showRoof,purlins:!!plan.showRoof,base:!!plan.showBinding,piles:!!plan.showPiles,rafters:false,dims:plan.showDimensions!==false,labels:plan.showLabels!==false}));
  const [layerMenu,setLayerMenu]=useState(false);
  const [turns,setTurns]=useState(false);
  const [trace,setTrace]=useState([]),[hovered,setHovered]=useState(null);
  const [opacity,setOpacity]=useState(68),[mode,setMode]=useState(initialSketch?'sketch':'pick'),[panel,setPanel]=useState('');
  const [draft,setDraft]=useState(null),[notice,setNotice]=useState(''),[pen,setPen]=useState(()=>defaultPen(sip.partitionFrameSection));
  useEffect(()=>setPen(defaultPen(sip.partitionFrameSection)),[sip.partitionFrameSection]);
  const [origin,setOrigin]=useState(null),[ghost,setGhost]=useState(null),[drag,setDrag]=useState(null);
  const [node,setNode]=useState(null),pointer=useRef(null);
  const [magnet,setMagnet]=useState(true),[snap,setSnap]=useState(null);
  const [dragOrigin,setDragOrigin]=useState(null);
  const dirty=!!draft,base=setup.base||plan;
  const current=draft?.plan||base;
  useEffect(()=>{onDirty?.(dirty);return ()=>onDirty?.(false)},[dirty,onDirty]);
  const sections=useMemo(()=>partitionSections(current),[current]);
  const [selection,setSelection]=useState(()=>{
    const hit=initialPoint&&nearest(sections,initialPoint);
    return hit&&lineDistance(hit.line,initialPoint)<.5?[hit.id]:[];
  });
  const chosen=selection.map(id=>sections.find(s=>s.id===id)).filter(Boolean);
  const ids=chosen.map(s=>s.id),first=chosen[0],sketch=mode==='sketch',draw=mode==='draw'||sketch;
  useEffect(()=>onSketch?.(sketch),[sketch,onSketch]);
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
  const guides=useMemo(()=>clearanceGuides(current,sections),[current,sections]);
  const top=first&&layers.purlins&&axisMatch(first,references.purlins);
  const bottom=first&&layers.base&&axisMatch(first,references.base);
  const targets=useMemo(()=>partitionTargets(current,{
    purlins:layers.purlins?references.purlins:[], nodes:layers.purlins?references.nodes:[],
    base:layers.base?references.base:[], piles:layers.piles?references.piles:[],
    rafters:layers.rafters?references.rafters:[]
  }),[current,layers,references]);
  const handles=mode==='pick'&&!multi?freePartitionEnds(first,targets):[];
  const hole=first&&node&&layers.purlins&&holeAt(first,node);
  const stop=()=>{pointer.current=null;setHovered(null);setTrace([]);setGhost(null);setDrag(null);setSnap(null);setDragOrigin(null)};
  function reset(){
    stop();setDraft(null);setNotice('');setOrigin(null);setPanel('');setNode(null);
    setSteps({past:[],future:[]});
  }
  function mayLeave(){
    return !dirty||window.confirm('Изменения перегородок ещё не применены. Выйти без них?');
  }
  function exit(){if(mayLeave())onExit()}
  const snapshot=(selection=ids)=>({draft,selection});
  function restore(step){
    stop();setDraft(step.draft);setSelection(step.selection);setNotice('');setOrigin(null);setPanel('');setNode(null);setMode('pick');
  }
  function undo(){
    if(origin){stop();setOrigin(null)}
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
    if(!draft||stale||setup.error||current.wallLayoutIssue)return;
    if(plan.layoutMode!=='walls'&&!window.confirm('Применить перегородки на плане? '+repairNote+' Комнат было '+plan.rooms.length+', станет '+current.rooms.length+'. Исходная планировка сохранится в резерве. Смета и раскрой пересчитаются.'))return;
    onSave(current);reset();
  }
  useEffect(()=>{
    api.current={mayLeave,activate:setTool,remove,draw:settings=>{
      stop();setPen(structuredClone(settings));setMode('draw');setPanel('');setLayerMenu(false);setOrigin(null);setSelection([]);setNotice('');
    }};
    const key=e=>{
      if(e.defaultPrevented||e.isComposing||e.target.closest?.('input,textarea,select:not([data-pd-picker]),dialog,[contenteditable=true],[role=dialog]'))return;
      const command=planKeyboardCommand(e);
      if(e.key==='Escape'){
        if(panel)setPanel('');else if(origin||pointer.current){stop();setOrigin(null);setNotice('')}
        else if(mode!=='pick')setTool('pick');else if(ids.length)choose(null);else exit();
      }else if(command==='undo'||command==='redo'){
        if(pointer.current)stop();else if(command==='undo')undo();else redo();
      }else if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){
        if(!e.repeat&&dirty&&!origin&&!pointer.current)apply();
      }else if(e.key==='Delete'||e.key==='Backspace'){
        if(!e.repeat&&ids.length)remove();
      }else if((e.metaKey||e.ctrlKey)&&!e.altKey&&(e.code==='KeyA'||/^[aф]$/i.test(e.key))){
        setTool('pick');setSelection(sections.map(s=>s.id));
      }else if(command==='select'&&!e.target.closest?.('button'))setTool('pick');
      else return;
      e.preventDefault();e.stopPropagation();
    };
    window.addEventListener('keydown',key,true);
    return ()=>{api.current=null;window.removeEventListener('keydown',key,true)};
  });
  function remove(){
    if(!ids.length){
      setTool('pick');setNotice('Выберите участок перегородки и нажмите корзину.');return;
    }
    stop();act({remove:true});
  }
  function act(change,keys=ids){
    if(stale||setup.error)return setup.error||'План изменён. Обновите выбор.';
    try{
      const result=editPartitions(current,keys,{...change,defaultType:sip.partitionType,defaultProfile:sip.partitionFrameSection,allowUnconnected:true});
      if(change.add||change.sketch){
        // A newly drawn line may cross existing walls. Keep the section
        // containing its midpoint active so the displayed reference stays put.
        const last=change.add||change.sketch.at(-1),id=result.ids.at(-1);
        const mid={x:(last.x1+last.x2)/2,y:(last.y1+last.y2)/2};
        const pieces=partitionSections(result.plan).filter(s=>s.host.id+'#0'===id);
        const section=nearest(pieces,mid);
        if(section){result.lastDrawn=section.id;result.ids[result.ids.length-1]=section.id}
      }
      if(result.removed){
        const {count,bearing,holes,merged}=result.removed;
        const details=[
          bearing?'Выбрана несущая перегородка. Проверьте опирание конструкций.':'',
          holes?'Вместе со стеной будут удалены проёмы и разрывы ('+holes+').':'',
          merged.length?'При объединении комнат исчезнут отдельные помещения и их настройки — '+merged.join(', ')+'.':''
        ].filter(Boolean);
        if(details.length&&!window.confirm(['Удалить выбранные участки ('+count+')?',...details,'До применения можно отменить действие.'].join('\n')))return;
        setNode(null);
      }
      // A sketch stays in drawing mode without a selection. Undoing its
      // first dimension edit should keep the measured section selected.
      setSteps({past:[...steps.past.slice(-49),snapshot(change.gap?keys:ids)],future:[]});
      setDraft({...result,signature});setSelection(result.ids);setNotice('');setPanel('');
      if(change.add){setMode(pen.continuous?'draw':'pick');if(pen.continuous)setSelection([]);setOrigin(null);setGhost(null)}
      if(change.sketch)setSelection([]);
      if(change.gap&&draw)setMode('pick');
    }catch(error){
      if(!change.gap)setNotice(error.message);
      return error.message;
    }
  }
  function choose(s,group=false,all=false,mark=null){
    setPanel('');setNotice('');setNode(mark);
    if(!s){setSelection([]);return}
    const keys=all?sections.filter(v=>v.group===s.group).map(v=>v.id):[s.id];
    setSelection(!group?keys:ids.includes(s.id)?ids.filter(k=>!keys.includes(k)):[...keys,...ids]);
  }
  function setTool(name){
    stop();setLayerMenu(false);setMode(mode===name?'pick':name);setOrigin(null);setNotice('');setPanel('');setNode(null);
    if(name==='draw'||name==='sketch')setSelection([]);
  }
  function selectNode(q){setMode('pick');choose(junctionSection(q,sections),false,false,q)}
  const lastTap=useRef(null);
  function radius(e,tolerance){
    return magnet&&!e.altKey?Math.min(.6,tolerance):0;
  }
  const wallDepthForPick=s=>Number(profileName(effective(s.host))?.split(/[× ]/).pop())/2000||.05;
  function down(e,p,tolerance){
    if(panel.startsWith('gap'))setPanel('');
    const hit=nearest(sections,p);
    const section=hit&&lineDistance(hit.line,p)<=Math.max(tolerance,wallDepthForPick(hit))?hit:null;
    const target=layers.purlins&&references.nodes.find(q=>Math.hypot(p.x-q.x,p.y-q.y)<tolerance*1.35);
    const handle=!e.shiftKey&&handles.find(q=>Math.hypot(p.x-q.x,p.y-q.y)<tolerance*.85);
    const grip=handle&&{...handle,wallId:first.host.id,
      anchor:{x:first.host['x'+(3-handle.index)],y:first.host['y'+(3-handle.index)]}};
    const start=draw?resolvePartitionPoint(p,targets,radius(e,tolerance),origin):null;
    if(draw){setSnap(start.snap);setGhost(origin?start.point:null);setNotice('')}
    if(sketch)setDragOrigin(start.point);
    pointer.current={p,start,grip,trace:sketch?[p]:null,unitsPerPixel:tolerance/(e.pointerType==='touch'?22:13),x:e.clientX,y:e.clientY,id:e.pointerId,section,target,group:e.shiftKey||mode==='group',tolerance};
    return !!(section||draw||target);
  }
  function movement(m,p,e){
    return partitionDrag(m.section,m.p,p,targets,radius(e,m.tolerance)*.8,m.selected);
  }
  function track(e,p,tolerance){
    const m=pointer.current;
    if(!m){
      if(e.pointerType==='touch'||e.buttons)return false;
      if(!draw){
        const s=nearest(sections,p);
        setHovered(s&&lineDistance(s.line,p)<=Math.max(tolerance,wallDepthForPick(s))?s.id:null);
        return false;
      }
      const hit=resolvePartitionPoint(p,targets,radius(e,tolerance),origin);
      setSnap(hit.snap);
      if(origin)setGhost(hit.point);
      return true;
    }
    if(m.id!==e.pointerId)return false;
    const moved=Math.hypot(e.clientX-m.x,e.clientY-m.y)>5;
    if(!moved&&!m.moved)return !!(m.section||draw||m.target);
    m.moved=true;
    if(sketch){
      const threshold=radius(e,m.tolerance);
      const end=straightEnd(m.start.point,p,targets,threshold,e.shiftKey);
      if(turns){
        if(Math.hypot(p.x-m.trace.at(-1).x,p.y-m.trace.at(-1).y)>m.unitsPerPixel*1.5)m.trace.push(p);
        try{
          const lines=sketchWalls([...m.trace,p],targets,threshold,m.unitsPerPixel);
          setTrace([{x:lines[0].x1,y:lines[0].y1},...lines.map(w=>({x:w.x2,y:w.y2}))]);
        }catch{setTrace([m.start.point,end.point])}
        setSnap(resolvePartitionPoint(p,targets,threshold).snap);
      }else{
        setGhost(end.point);setSnap(end.snap);
      }
    }else if(draw||m.grip){
      const a=m.grip?.anchor||origin||m.start.point;
      const end=resolvePartitionPoint(p,targets,radius(e,m.tolerance),a,m.grip);
      setDragOrigin(a);setGhost(end.point);setSnap(end.snap);
    }else if(m.section){
      if(!m.keys){
        m.keys=ids.includes(m.section.id)||m.group?[m.section.id,...ids.filter(k=>k!==m.section.id)]:[m.section.id];
        m.selected=sections.filter(s=>m.keys.includes(s.id));
        setNode(null);setNotice('');
      }
      const preview=movement(m,p,e);
      setDrag({...preview,keys:m.keys});setSnap(preview.snap);
    }
    return !!(m.section||draw||m.target);
  }
  function up(e,p){
    const m=pointer.current;
    if(!m||m.id!==e.pointerId)return;
    stop();
    if(sketch){
      if(!m.moved){
        if(m.section){setTool('pick');choose(m.section)}
        else setNotice('Проведите линию пальцем или мышью.');
        return;
      }
      try{
        const threshold=radius(e,m.tolerance),a=m.start.point;
        const b=straightEnd(a,p,targets,threshold,e.shiftKey).point;
        if(!turns&&Math.hypot(b.x-a.x,b.y-a.y)<.05)throw Error('Проведите линию длиннее.');
        const lines=turns?sketchWalls([...m.trace,p],targets,threshold,m.unitsPerPixel):
          [{x1:a.x,y1:a.y,x2:b.x,y2:b.y}];
        act({sketch:lines.map(w=>({...pen,...w}))});
      }catch(error){setNotice(error.message)}
      return;
    }
    if(m.grip){
      if(m.moved){
        const {point}=resolvePartitionPoint(p,targets,radius(e,m.tolerance),m.grip.anchor,m.grip);
        act({endpoint:{index:m.grip.index,point}});
      }
      return;
    }
    if(draw){
      const a=origin||(m.moved?m.start.point:null);
      if(!a){setOrigin(m.start.point);setSnap(m.start.snap);return}
      const b=m.moved?resolvePartitionPoint(p,targets,radius(e,m.tolerance),a).point:m.start.point;
      if(Math.hypot(a.x-b.x,a.y-b.y)<.05){setNotice('Выберите другую точку для конца перегородки');return}
      act({add:lineWithProfile({x1:a.x,y1:a.y,x2:b.x,y2:b.y},pen)});return;
    }
    if(m.moved){
      if(m.keys){
        setSelection(m.keys);setPanel('');
        const {mm}=movement(m,p,e);
        if(mm)act({mm},m.keys);
      }
      return;
    }
    if(m.target&&!m.section&&!m.group){selectNode(m.target);return}
    const now=Date.now(),twice=m.section&&!m.group&&lastTap.current?.id===m.section.id&&now-lastTap.current.time<340;
    lastTap.current=twice?null:{id:m.section?.id,time:now};
    choose(m.section,m.group,twice);
  }
  const startPoint=origin||dragOrigin;
  const measured=drag?.first||first||(draw&&!origin&&sections.find(s=>s.id===draft?.lastDrawn));
  const live=!!(drag||startPoint||trace.length);
  const spans=useMemo(()=>{
    const a=trace.length>1?trace.at(-2):startPoint;
    const b=trace.length>1?trace.at(-1):ghost;
    if(a&&b&&Math.hypot(a.x-b.x,a.y-b.y)>=.05){
      const segment={x1:a.x,y1:a.y,x2:b.x,y2:b.y};
      if(draw){
        const w=sketch?segment:lineWithProfile(segment,pen);
        return clearanceSpans(w,draftDepth(pen)/2,guides);
      }
      if(first){
        const half=guides.find(g=>g.id===first.id)?.depth;
        if(half)return clearanceSpans(segment,half,guides.filter(g=>g.wall!==first.host));
      }
    }
    if(!measured||startPoint)return [];
    return sectionSpans(measured,guides,drag?.keys,drag?.mm);
  },[measured,drag,trace,startPoint,ghost,draw,sketch,pen,guides,first]);
  const clear=panel.startsWith('gap')?Number(panel.at(-1)):null;
  function setGap(side,mm){
    if(!measured||live)return 'Завершите перемещение.';
    if(mm===spans[side]?.mm){setPanel('');return}
    return act({gap:{side,mm}},first?ids:[measured.id]);
  }
  const desk={refs:references,sketch,layers,opacity,sections,ids:drag?.keys||ids,trace,hovered,origin:startPoint,ghost,drag,snap,handles};
  const shown=useMemo(()=>({...current,showLabels:layers.labels,showDimensions:layers.dims,showPlan:true}),[current,layers.labels,layers.dims]);
  const layer={down,track,up,cancel:stop,leave:event=>{if(!pointer.current&&event.pointerType!=='touch'){setHovered(null);setSnap(null);setGhost(null)}},render:(p,unit)=><Overlay desk={desk} p={p} unit={unit}/>,
    dimensions:(svg,project,view,rotation)=>dimensionLayout({
      svg,project,view,rotation,spans,live,editing:clear,open:i=>{setNotice('');setPanel('gap'+i)},close:()=>setPanel(''),submit:setGap
    })};
  const toggle=name=>{setPanel(panel===name?'':name);setNotice('')};
  function specify(change){
    if(change.bearing!=null&&specs.length&&specs.every(t=>!!t.bearing===change.bearing))return;
    if(!draw){act(change);return}
    if(change.bearing!=null)setPen({...pen,bearing:change.bearing,...(pen.partitionType==='sip'?{}:{frameProfile:roleProfile(pen.frameProfile,false),bearingProfile:roleProfile(pen.frameProfile,true)})});
    if(change.profile)setPen({...pen,partitionType:'frame',frameProfile:change.profile,bearingProfile:change.profile});
    if(change.sip)setPen({...pen,partitionType:'sip',sipThickness:change.sip});
    setPanel('');
  }
  const delta=drag?.mm||0;
  const shifted=first&&normal(first);
  const sign=shifted==='x'&&first.uy>0||shifted==='y'&&first.ux<0?-1:1;
  const repairNote=plan.layoutMode!=='walls'?partitionRepairNote(base):'';
  const error=stale?'План изменён. Отмените предпросмотр и повторите выбор.':notice||setup.error||references.error||(current.wallLayoutIssue?'Соедините набросок с перегородкой или наружной стеной, чтобы определить комнаты.':'');
  const extra=hole?'Под Т-узлом по проекции проём '+fmt(hole.width*1000)+'. Проверьте опирание.':
    node||bearing?'Опирание и сечение требуют проверки по проекту.':multi&&parallelCount<ids.length?'Сдвиг параллельных участков · '+parallelCount+' из '+ids.length:'';
  return <>
    <div className="pd-head pd-inline">
      <div className="pd-actions pd-modes">
        <Strip label="Построение перегородок">
          <Action name="Выбор участка" icon={MousePointer2} pressed={mode==='pick'} onClick={()=>setTool('pick')}>Выбор</Action>
          <Action name="Новая линия" icon={Plus} pressed={mode==='draw'} onClick={()=>setTool('draw')}>Линия</Action>
          {sketch&&<Action name="Рисовать с поворотами" icon={PencilLine} pressed={turns} onClick={()=>{stop();setTurns(!turns)}}>С поворотами</Action>}
          <Action name="Слои на плане" icon={Layers3} pressed={layerMenu} onClick={()=>setLayerMenu(!layerMenu)}>Слои</Action>
        </Strip>
        {first&&<Action name="Удалить перегородку" title="Удалить выбранные участки (Delete)" icon={Trash2} className="pd-delete" aria-keyshortcuts="Delete Backspace" onClick={remove}>Удалить</Action>}
        <Action name="Выйти из перегородок" icon={X} onClick={exit}>Закрыть</Action>
      </div>
      {layerMenu&&<Strip label="Слои перегородок">
        {config.map(([key,label,Icon,tone])=><Action key={key} name={label} icon={Icon} disabled={references[key]?.length===0}
          style={{'--tone':tone}} pressed={layers[key]&&references[key]?.length!==0} data-pd-layer={key} onClick={()=>{stop();setLayers({...layers,[key]:!layers[key]})}}><span>{label}</span></Action>)}
        <label className="pd-opacity"><input type="range" min="10" max="100" step="1" value={opacity} aria-label="Видимость наложенных слоёв" onChange={e=>setOpacity(+e.target.value)}/>{opacity}%</label>
      </Strip>}
      <div className="pd-actions">
        <Strip label="Редактирование перегородок">
          <Action name="Отменить" title="Отменить (Ctrl+Z)" aria-keyshortcuts="Control+z Meta+z" icon={Undo2} disabled={!history.canUndo&&!origin&&!dirty} onClick={undo}/>
          <Action name="Повторить" title="Повторить (Ctrl+Y или Ctrl+Shift+Z)" aria-keyshortcuts="Control+y Control+Shift+z Meta+Shift+z" icon={Redo2} disabled={!!origin||(!localRedo&&(!history.canRedo||dirty))} onClick={redo}/>
          <Action name="Групповой выбор" icon={Scan} pressed={mode==='group'} onClick={()=>setTool('group')}>Группа</Action>
          <Action name="Привязка к узлам и осям" icon={Magnet} pressed={magnet} onClick={()=>{stop();setMagnet(!magnet)}}>Привязка</Action>
          <Action name="Наружные стены" icon={House} disabled={plan.house.contourDefined===false} onClick={()=>{if(mayLeave()){onSketch?.(false);onOutside()}}}>Стены</Action>
          <Action name="Вписать план" icon={Focus} onClick={fit}/>
          <Action name="Уменьшить" icon={Minus} onClick={()=>onZoom(Math.max(35,zoom-25))}/>
          <Action name="Увеличить" icon={Plus} onClick={()=>onZoom(Math.min(2000,zoom+25))}/>
          <Action name="Расширенные настройки" icon={Settings2} disabled={dirty} onClick={()=>onMore(!draw&&first?.host.id)}>Настройки</Action>
        </Strip>
      </div>
    </div>
    {children(shown,layer)}
    <div className="pd-foot pd-inline">
      <div className="pd-actions" data-picked={first?true:undefined}>
        <Strip label="Действия с участком">
          {!draw&&<select data-pd-picker="" value={first?.id||''} aria-label="Участок перегородки" onChange={e=>choose(sections.find(s=>s.id===e.target.value),mode==='group')}>
            <option value="">Перегородки</option>{sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>}
          {multi&&<b>×{ids.length}</b>}
          {(first||draw)&&<>
            <Action name="Обычная" pressed={specs.every(t=>!t.bearing)} onClick={()=>specify({bearing:false})}>Обычная</Action>
            <Action name="Несущая" icon={PanelTop} pressed={bearing} onClick={()=>specify({bearing:true})}>Несущая</Action>
            <Action name="Сечение" icon={SlidersHorizontal} pressed={panel==='profile'} onClick={()=>toggle('profile')}>{profile}</Action>
          </>}
          {first&&<Action name="Сдвиг" icon={Move} pressed={panel==='move'} onClick={()=>toggle('move')}>Сдвиг</Action>}
          {first&&<Action name="Вся перегородка" icon={AlignCenterHorizontal} onClick={()=>choose(first,false,true)}>Вся линия</Action>}
          {first&&<Action name="Снять выделение" icon={X} onClick={()=>choose(null)}/>}
          {!draw&&!first&&<strong className="pd-guide">Нажмите на стену и потяните</strong>}
        </Strip>
        {(dirty||origin)&&<div className="pd-commit">
          <Action name={origin?'Отменить начало линии':'Отменить предпросмотр'} icon={X} onClick={origin?undo:reset}/>
          {dirty&&<Action name="Применить" title="Применить (Ctrl+Enter)" aria-keyshortcuts="Control+Enter Meta+Enter" icon={Check} className="pd-save" disabled={stale||clear!=null||!!current.wallLayoutIssue} onClick={apply}>Применить</Action>}
        </div>}
      </div>
      {panel==='profile'&&<Strip label="Материал перегородки">
        {PARTITION_BOARD_PROFILES.map(({id})=><Action key={id} name={id.replace('x','×')} pressed={profile===id.replace('x','×')} onClick={()=>specify({profile:id})}>{id.replace('x','×')}</Action>)}
        {[124,174,224].map(n=><Action key={n} name={'SIP '+n} pressed={profile==='SIP '+n} onClick={()=>specify({sip:n})}>SIP {n}</Action>)}
      </Strip>}
      {first&&panel==='move'&&<form className="pd-number" key={panel+first.id} onSubmit={e=>{
        e.preventDefault();
        const value=e.currentTarget.elements.mm.valueAsNumber;
        const direction=e.nativeEvent.submitter?.value==='minus'?-1:1;
        act({mm:direction*value*sign});
      }}>
        <label>Сдвиг <input name="mm" aria-label="Миллиметры" defaultValue={100} type="number" inputMode="numeric" min="1" max="99999" required/> мм</label>
        <button value="minus" aria-label="Сдвинуть назад">{arrow(first,-sign)}</button>
        <button value="plus" aria-label="Сдвинуть вперёд">{arrow(first,sign)}</button>
        <Action name="Закрыть ввод" icon={X} onClick={()=>setPanel('')}/>
      </form>}
      <Strip label="Привязки и размеры">
        {snap&&<strong className="pd-snap-status"><Magnet size={15}/>{snap.label}</strong>}
        {ghost&&startPoint&&<b>{fmt(1000*Math.hypot(startPoint.x-ghost.x,startPoint.y-ghost.y))}</b>}
        {sketch&&!ghost&&<small>{turns?'С поворотами':'Один штрих — одна прямая'} · «Выбор» для сдвига</small>}
        {mode==='draw'&&!ghost&&!snap&&<small>{startPoint?'Укажите конец':'Две точки или протяните линию'} · {magnet?'Привязка включена':'Без привязки'}</small>}
        {drag&&<strong className="pd-snap-status">Сдвиг {dist(drag.first,drag.mm)}</strong>}
        {handles.length>0&&!ghost&&!drag&&<small>Потяните за зелёную точку на конце</small>}
        {first&&<>
          {!ghost&&<b>{multi?ids.length+' уч. · ':''}{fmt(chosen.reduce((sum,s)=>sum+(s.b-s.a)*1000,0))}{delta?' · '+dist(first,delta):''}</b>}
          {[[top,'Прогон','#6743ad'],[bottom,'Обвязка','#a74e0e']].map(([a,label,tone])=>a&&
            <Action key={label} name={label+' · '+a.name} style={{'--tone':tone}} className="pd-axis" icon={Magnet} disabled={!a.delta} onClick={()=>act({mm:a.delta})}>
              {a.name} · {dist(first,a.delta-delta)}{a.delta?' · К оси':''}
            </Action>)}
          {layers.dims&&!multi&&spans.map((g,i)=>g?.mm>0&&<Action key={i} name={'Размер '+(i?'Б':'А')} disabled={live} pressed={clear===i} onClick={()=>toggle('gap'+i)}>{arrow(measured,i?1:-1)} {fmt(g.mm)}</Action>)}
        </>}
        {!draw&&layers.purlins&&references.nodes.map((q,i)=><Action key={i} name={'Проверить Т-узел '+(i+1)} pressed={node===q} onClick={()=>selectNode(q)}>Т-узел {i+1}</Action>)}
        {!first&&!draw&&!drag&&<small>Shift или «Группа» для нескольких участков</small>}
      </Strip>
      {(error||extra||dirty||repairNote)&&<div className="pd-note" role={error?'alert':'status'}>{error||[repairNote,dirty?(draft.removed?'Удалено участков · '+draft.removed.count:'Предпросмотр')+' · нажмите «Применить»':'',extra].filter(Boolean).join(' · ')}</div>}
    </div>
  </>;
}
