import {useEffect,useMemo,useRef,useState} from 'react';
import {RotateCw,Trash2,X,Armchair,Check,Plus,Copy,Shuffle,Undo2,Redo2} from 'lucide-react';
import {useProject} from '../state/ProjectContext.jsx';
import {PLACEMENT_PRESETS,findPlacementPreset} from '../state/placement-model.js';
import {pointInPolygon,roomPoints} from '../planner/geometry.js';
import {footprint,furnishingPlan,purposes,purposeOf,furnitureItem,spaceFor} from '../planner/furnishing.js';
import {PlacementSymbol} from './PlacementClassicSymbol.jsx';

const catalog=PLACEMENT_PRESETS.filter(i=>i.layer==='furniture');
const mm=x=>Math.round(x*1000);
function Artwork({item}){
 const k=item.kind;
 if(k==='bed'||k==='single-bed')return <g fill="#fffdf7" stroke="#786f62" strokeWidth="1.3" strokeLinejoin="round">
   <rect x="1" y="1" width="98" height="98" rx="2"/>
   <rect x="4" y="5" width="90" height="90" rx="3"/>
   {(k==='bed'?[10,53]:[22]).map(y=><rect key={y} x="7" y={y} width="19" height={k==='bed'?37:56} rx="4"/>)}
   <path d="M33 5V95M41 5V95L94 85V5Z" fill="#f4efe5"/>
 </g>;
 return <PlacementSymbol kind={k} view="plan"/>;
}
export function FurnitureLayer({p,items,selected,preview,room,warning}){
 if(!items?.length&&!room)return null;
 const scale=Math.abs(p(1,0).x-p(0,0).x);
 return <g className="eft-furniture" pointerEvents="none">
   {room&&<polygon points={roomPoints(room).map(t=>{const a=p(t.x,t.y);return a.x+','+a.y}).join(' ')} fill="#78a83c0b" stroke="#618e47" strokeDasharray="6 4"/>}
   {items.map(item=>{
     const i=preview?.id===item.id?preview:item,q=p(i.x,i.y),w=i.width*scale,h=i.depth*scale;
     const picked=selected===i.id;
     return <g key={item.id} data-furnishing={item.id} transform={'translate('+q.x+' '+q.y+') rotate('+(i.rotation||0)+')'}>
       <svg x={-w/2} y={-h/2} width={w} height={h} viewBox="0 0 100 100" preserveAspectRatio="none"><Artwork item={i}/></svg>
       {picked&&<rect x={-w/2} y={-h/2} width={w} height={h} rx="3" stroke={warning?'#bb3628':'#138349'} strokeWidth="2" fill={warning?'#c536251c':'#40ae6017'}/>}
     </g>;
   })}
 </g>
}
function Size({name,value,onChange}){
 return <label>{name} <input key={value} type="number" inputMode="numeric" min="50" max="20000" defaultValue={mm(value)}
   onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
   onBlur={e=>{const v=+e.target.value;if(v>=50&&v<=20000&&v!==mm(value))onChange(v/1000);e.target.value=mm(value)}}/> мм</label>
}
export default function PlanFurniture({floor,plan,stairs,exit,children}){
 const {project,commit,undo,redo,canUndo,canRedo}=useProject();
 const items=project.placement.items;
 const placed=useMemo(()=>items.filter(i=>i.floor===floor&&i.layer==='furniture'),[items,floor]);
 const rooms=plan.rooms.filter(r=>r.include!==false);
 const [picked,pick]=useState(''),[roomId,setRoom]=useState(''),[custom,customize]=useState({});
 const [kind,choose]=useState(''),[pending,setPending]=useState(null),[preview,show]=useState(null),[note,tell]=useState('');
 const [variant,setVariant]=useState(0),drag=useRef(null);
 const room=rooms.find(r=>r.id===roomId)||rooms[0];
 const selected=placed.find(i=>i.id===picked);
 const list=pending?[...placed.filter(i=>!pending.remove.has(i.id)),...pending.added]:placed;
 const at=p=>rooms.find(r=>pointInPolygon(p,roomPoints(r)));
 const use=r=>custom[r.id]||purposeOf(r);
 const linked=i=>items.some(o=>o.linkedApplianceId===i.id)||project.placement.routes.some(r=>[r.fromId,r.toId,r.fromItemId,r.targetItemId].includes(i.id));
 const validate=i=>{
   const host=at(i);
   return host?spaceFor(plan,host,stairs,items.filter(x=>x.id!==i.id&&x.floor===floor&&['furniture','appliance'].includes(x.layer)))(i):'Выберите место внутри комнаты';
 };
 const save=(add,remove=new Set())=>{
   commit(n=>{n.placement.items=[...n.placement.items.filter(i=>!remove.has(i.id)),...add];return n});
   tell('');setPending(null);choose('');
 };
 const put=i=>{
   const error=validate(i);
   if(error){tell(error);return}
   const r=at(i);
   save([{...i,roomId:r.id,autoPose:null,wallRef:''}],new Set([i.id]));pick(i.id);setRoom(r.id);
 };
 const erase=()=>{if(!selected)return;if(linked(selected)){tell('Есть подключения. Сначала отсоедините их в «Мебель и инженерия».');return}save([],new Set([picked]));pick('')};
 const fill=(all,step=0)=>{
   const target=(all?rooms:[room]).filter(r=>use(r)!=='empty');
   if(!target.length){tell('Укажите назначение комнаты.');return}
   const result=furnishingPlan(plan,floor,items.map(i=>i.autoPose&&linked(i)?{...i,autoPose:null}:i),target.map(r=>[r,use(r)]),stairs,step);
   if(!result.added.length){tell('Нет места для новых предметов или комплект уже собран.');return}
   setPending({...result,all});pick('');choose('');setVariant(step);tell('');
 };
 const stop=()=>{drag.current=null;show(null)};
 const leave=()=>!pending||window.confirm('Закрыть без применения расстановки?');
 useEffect(()=>{
   function key(e){
     if(e.target.closest('input,select,textarea,dialog'))return;
     if(e.key==='Escape'){
       if(pending)setPending(null);else if(kind)choose('');else if(selected)pick('');else exit();
     }else if(['Delete','Backspace'].includes(e.key)&&selected)erase();
     else if((e.metaKey||e.ctrlKey)&&['KeyZ','KeyY'].includes(e.code)){
       if(pending)setPending(null);else if(e.shiftKey||e.code==='KeyY')redo();else undo();
     }else return;
     e.preventDefault();e.stopImmediatePropagation();
   }
   window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true)
 });
 const desk={decor:list,
   down(e,p){
     if(pending)return false;
     const hit=!kind&&[...placed].reverse().find(i=>pointInPolygon(p,footprint(i,.04)));
     drag.current={p,hit,id:e.pointerId};tell('');return true;
   },
   track(e,p){
     const d=drag.current;if(!d||d.id!==e.pointerId)return false;
     if(d.hit&&Math.hypot(p.x-d.p.x,p.y-d.p.y)>.025){
       d.move={...d.hit,x:Math.round((d.hit.x+p.x-d.p.x)*100)/100,y:Math.round((d.hit.y+p.y-d.p.y)*100)/100};
       pick(d.hit.id);show(d.move);
     }
     return true;
   },
   up(e,p){
     const d=drag.current;stop();if(!d||d.id!==e.pointerId)return;
     if(d.move){if(linked(d.hit)){tell('Переместите подключённый прибор в «Мебель и инженерия».');return}put(d.move);return}
     const host=at(p);if(host)setRoom(host.id);
     if(kind){put(furnitureItem(kind,floor,host?.id,p.x,p.y));return}
     pick(d.hit?.id||'');
   },cancel:stop,
   render:p=><FurnitureLayer {...{p,preview,selected:picked,items:list,room,warning:preview&&validate(preview)}}/>
 };
 const lock=selected&&linked(selected);
 return <>
   <div className="unified-bar furniture-bar">
     <Armchair/><b>Мебель</b>
     <button aria-label="Отменить" disabled={!canUndo||!!pending} onClick={undo}><Undo2/></button>
     <button aria-label="Повторить" disabled={!canRedo||!!pending} onClick={redo}><Redo2/></button>
     <button className="u-end" aria-label="Закрыть мебель" onClick={()=>{if(leave())exit()}}><X/></button>
   </div>
   {!pending&&room&&<div className="unified-bar u-furnish-options">
     <select aria-label="Комната для мебели" value={room.id} onChange={e=>{setRoom(e.target.value);pick('')}}>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>
     <select aria-label="Назначение комнаты" value={use(room)} onChange={e=>customize({...custom,[room.id]:e.target.value})}>{Object.entries(purposes).map(([k,[label]])=><option key={k} value={k}>{label}</option>)}</select>
     <button className="u-primary" onClick={()=>fill(false)}>Обставить</button><button onClick={()=>fill(true)}>Весь этаж</button>
   </div>}
   {children(desk)}
   <div className="unified-bar u-furnish-edits">
    {pending?<><b>Добавить {pending.added.length} · заменить {pending.remove.size}</b>
      <button onClick={()=>fill(pending.all,variant+1)}><Shuffle/> Ещё вариант</button>
      <button onClick={()=>setPending(null)}><X/>Отмена</button>
      <button className="u-primary" onClick={()=>save(pending.added,pending.remove)}><Check/>Применить</button></>:<>
      <select aria-label="Добавить мебель" value={kind} onChange={e=>{choose(e.target.value);pick('');tell('')}}>
       <option value="">＋ Добавить предмет</option>{catalog.map(i=><option key={i.id} value={i.id}>{i.label}</option>)}
      </select>
      {selected&&<>
       <b>{selected.label||findPlacementPreset(selected.kind)?.label}</b>
       <button aria-label="Повернуть мебель" disabled={lock} onClick={()=>put({...selected,rotation:(selected.rotation+90)%360})}><RotateCw/></button>
       <button aria-label="Копировать мебель" onClick={()=>{choose(selected.kind);pick('')}}><Copy/></button>
       <button aria-label="Удалить мебель" onClick={erase}><Trash2/></button>
       {!lock&&<><Size name="Ширина" value={selected.width} onChange={width=>put({...selected,width})}/>
       <Size name="Глубина" value={selected.depth} onChange={depth=>put({...selected,depth})}/></>}
      </>}
      <select value={selected?.id||''} aria-label="Мебель этажа" onChange={e=>{pick(e.target.value);choose('');tell('')}}><option value="">Предметы · {placed.length}</option>{placed.map((i,n)=><option key={i.id} value={i.id}>{n+1}. {i.label||i.kind}</option>)}</select>
    </>}
   </div>
   <div className="unified-note" role="status">{note||(pending?(pending.missing.length?'Не поместились · '+pending.missing.join(', '):'Предпросмотр. Ручная расстановка сохранится.'):!room?'Сначала создайте комнаты.':kind?'Коснитесь места на плане':selected?validate(selected)||'Потяните за предмет, чтобы переместить.':'Выберите комнату на плане. Ручная мебель сохранится.')}</div>
 </>
}
