import {useRef,useState} from 'react';
import {Armchair,Layers3,PanelTop,Columns2,House,MoreHorizontal,Grid2x2,DoorOpen,Construction,Triangle,Copy,MousePointer2,PanelsTopLeft,BrickWall,X,Magnet} from 'lucide-react';
import {toolIcons} from '../components/ProjectIcons.jsx';
import {lineDistance} from '../planner/partition-workspace.js';
import {openingLineGeometry} from '../planner/opening-drawing.js';

export const rail=[
 ['partitionSketch','Набросок',null],['wall','Стены',Columns2],['window','Окна',Grid2x2],
 ['door','Двери',DoorOpen],['terrace','Терраса',House],['furniture','Мебель',Armchair],
 ['frame','Каркас',Construction],['piles','Сваи',toolIcons.pile],['roof','Крыша',Triangle],
 ['dimension','Размер',toolIcons.dimension],['more','Ещё',MoreHorizontal]
];
export const groups={
 window:['window','repeatWindow','studio','facade'],
 door:['door','garage','repeatDoor','gap'],
 terrace:['terrace','porch','railing','frameTerrace'],
 frame:['nodes','elevation','facade','framePost','frameBeam','roofAxis','roofTruss','roofPost','frameTerrace','frameWindow','frameDoor'],
 piles:['selectPiles','selectBinding','pile','pileRow','equalSpacing','bindingLine','foundationGrid'],
 roof:['roofAxis','roofBeam','roofTruss','roofPost','roofTrussAuto','roofAuto','roofPan'],
 dimension:['dimension','guide','annotation'],
 more:['houseContour','attachedContour','room','polygon','stairOpening','bearingWall','gap','structuralFrame']
};
const extra={
 selectPiles:['Сваи',toolIcons.pile],selectBinding:['Обвязка',toolIcons.bindingLine],
 garage:['Ворота',DoorOpen],repeatDoor:['Повторить дверь',Copy],studio:['Конструктор',PanelsTopLeft],
 elevation:['Развёртка',PanelTop],facade:['Витраж',Grid2x2],nodes:['Опирание',Construction]
};
export function GroupStrip({group,tools,run,tool,layer}){
 if(!groups[group])return null;
 return <div className="unified-bar group-strip" aria-label="Команды инструмента">
 {groups[group].map(id=>{
   const [label,Icon]=extra[id]||tools.find(t=>t[0]===id).slice(1);
   return <button key={id} title={label} data-tool={id} aria-label={label} aria-pressed={tool===id||tool==='select'&&id==='selectPiles'&&layer==='piles'||tool==='select'&&id==='selectBinding'&&layer==='binding'} onClick={()=>run(id)}>
     <Icon/>{id==='bindingLine'?'Линия обвязки':id==='window'?'Поставить':id==='frameBeam'?'Балка':label}</button>
 })}</div>
}
const layers=[
 ['roof','Крыша','#355d97'],['rafters','Стропила','#4085b3'],['purlins','Прогоны','#7436ba'],
 ['frame','Силовой каркас','#29488d'],['plan','План','#353b35'],['furniture','Мебель','#876644'],
 ['binding','Обвязка','#b36817'],['piles','Сваи','#995516'],['nodes','Узлы','#d85b00'],
 ['dims','Размеры','#14698d'],['labels','Подписи','#536155']
];
export function ViewLayers({state,patch,close,desk=false}){
 return <div className="u-layers" role="group" aria-label="Слои плана">
   <div><b><Layers3 size={18}/> Слои</b><button aria-label="Закрыть слои" onClick={close}><X size={18}/></button></div>
   <div>{[['Планировка',['plan','labels','dims','furniture']],['Опирание',['plan','piles','binding','purlins','nodes','frame']],['Каркас',['plan','frame','rafters','purlins','nodes']],['Все',layers.map(l=>l[0])]].map(([name,keys])=>
    <button key={name} onClick={()=>patch(Object.fromEntries(layers.map(([k])=>[k,keys.includes(k)])))}>{name}</button>)}</div>
   {layers.map(([id,label,color])=><button type="button" role="switch" aria-checked={state[id]} key={id} disabled={desk&&id==='plan'}
     aria-label={(state[id]?'Скрыть':'Показать')+' слой '+label} onClick={()=>patch({[id]:!state[id]})}>
     <i style={{background:color}}/>{label}<span/></button>)}
   <label>Насыщенность наложений <input aria-label="Насыщенность наложений" type="range" min="10" max="100" value={state.opacity} onChange={e=>patch({opacity:+e.target.value})}/></label>
   <small>Видимость не влияет на смету. Привязки при рисовании стен настраиваются отдельно.</small>
 </div>
}

export function bearingNodes(refs,plan){
 if(!refs)return [];
 const points=[];
 const add=(p,w,opening)=>{
   const found=points.find(v=>Math.hypot(v.x-p.x,v.y-p.y)<.02);
   if(found){if(opening)found.opening=opening;return}
   const nearest=refs.piles.reduce((d,q)=>Math.min(d,Math.hypot(q.x-p.x,q.y-p.y)),Infinity);
   const offset=refs.base.reduce((d,v)=>Math.min(d,lineDistance(v,p)),Infinity);
   points.push({...p,name:w.name,opening,nearest,offset});
 };
 for(const w of refs.purlins){
   const a={x:w.x1,y:w.y1},b={x:w.x2,y:w.y2};
   for(const o of plan.openings.filter(o=>o.include!==false)){
     const l=openingLineGeometry(o,o,o.width),dx=b.x-a.x,dy=b.y-a.y,sx=l.x2-l.x1,sy=l.y2-l.y1;
     const det=dx*sy-dy*sx;if(Math.abs(det)<1e-7)continue;
     const t=((l.x1-a.x)*sy-(l.y1-a.y)*sx)/det;
     const p={x:a.x+t*dx,y:a.y+t*dy};
     if(lineDistance(l,p)<.001&&lineDistance(w,p)<.19)add(p,w,o);
   }
   for(const q of [a,b,...refs.nodes,...(refs.posts||[])])if(lineDistance(w,q)<.02)add(q,w);
 }
 return points.sort((a,b)=>Number(!!b.opening)-Number(!!a.opening));
}
export function ReferenceLayer({refs,points,index,p,unit,state,desk=false,pick}){
 if(!refs)return null;
 const lines=list=>list.map(v=>{const a=p(v.x1,v.y1),b=p(v.x2,v.y2);return 'M'+a.x+' '+a.y+'L'+b.x+' '+b.y}).join('');
 return <g pointerEvents="none" opacity={state.opacity/100} className="u-refs">
  {!desk&&state.rafters&&<path d={lines(refs.rafters)} stroke="#5287aa" strokeWidth={unit} fill="none"/>}
  {!desk&&state.purlins&&<path d={lines(refs.purlins)} stroke="#7832bd" strokeWidth={2.5*unit} strokeDasharray={8*unit+' '+3*unit} fill="none"/>}
  {state.frame&&refs.posts?.map((t,k)=>{const q=p(t.x,t.y);return <rect key={k} x={q.x-4*unit} y={q.y-4*unit} width={8*unit} height={8*unit} fill="#1756aa" stroke="white"/>})}
  {state.nodes&&points.map((t,k)=>{
    const q=p(t.x,t.y),picked=k===index;
    return <g key={k} pointerEvents={pick?'all':'none'} style={{cursor:pick?'pointer':undefined}} onPointerDown={e=>{e.stopPropagation();pick?.(k)}} transform={'translate('+q.x+' '+q.y+') scale('+unit+')'}>
      <circle r={picked?13:8} stroke={t.opening?'#c43e11':'#b36e0e'} fill={picked?'#ffecb3':'#fff'} strokeWidth={picked?3:1.5}/>
      <text fontSize={picked?13:10} textAnchor="middle" y="3.5" fill="#663500" fontWeight="700">{k+1}</text>
    </g>
  })}
 </g>
}
export function NodeStrip({points,index,set,open}){
 const item=points[index]||points[0];
 const dist=v=>Number.isFinite(v)?Math.round(v*1000)+' мм':'нет данных';
 return <div className="unified-bar u-node" role="status">
  {!item?'На плане нет доступных узлов прогонов':<>
    <select aria-label="Узел опирания" value={points.indexOf(item)} onChange={e=>set(+e.target.value)}>{points.map((q,i)=><option value={i} key={i}>Узел {i+1} · {q.name}</option>)}</select>
    <b>{item.opening?'Над проёмом '+Math.round(item.opening.width*1000)+' мм':'Ось прогона'}</b>
    <span>До оси обвязки {dist(item.offset)} · до сваи {dist(item.nearest)}</span>
    <button onClick={()=>open(item)}>На развёртке</button>
    <small>Проекция · опирание требует проверки</small>
  </>}
 </div>
}
export function Dock({children}){
 const [size,resize]=useState(56),drag=useRef(null);
 return <section className="u-dock" style={{flexBasis:size+'%'}} aria-label="Развёртка на плане">
   <div className="u-grip" role="separator" tabIndex={0} aria-label="Высота развёртки" aria-valuenow={size}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current=e.currentTarget.closest('.planner-canvas').getBoundingClientRect()}}
    onPointerMove={e=>{const r=drag.current;if(r)resize(Math.min(81,Math.max(28,100*(r.bottom-e.clientY)/r.height)))}}
    onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}
    onDoubleClick={()=>resize(size>60?48:79)} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();resize(Math.max(28,Math.min(81,size+(e.key==='ArrowUp'?5:-5))))}}}/>
   {children}
 </section>
}
