import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {foundationDistances} from '../planner/foundation-distances.js';
import './pile-dimensions.css';

const stop=e=>e.stopPropagation();

function DistanceDialog({measure,row,onChange,onClose}){
 const ref=useRef(null);
 const [value,write]=useState(String(Math.round(measure.meters*1000)));
 const [error,tell]=useState('');
 useEffect(()=>{
   const dialog=ref.current;
   dialog.showModal();
   dialog.querySelector('input').select();
   return ()=>dialog.close();
 },[]);
 return createPortal(<dialog ref={ref} className="pile-distance-dialog" onCancel={onClose}
    onKeyDown={stop} onPointerDown={stop} onPointerUp={stop} onClick={stop} aria-label="Изменить расстояние">
   <form onSubmit={e=>{
     e.preventDefault();e.stopPropagation();
     try{onChange(measure,Number(value));onClose();}catch(err){tell(err.message);}
   }}>
    <strong>{row?'Переместить ряд':'Переместить опору'}</strong>
    <label>{row?'Расстояние от оси ряда до соседней опоры, мм':'Расстояние между центрами, мм'}
     <input inputMode="numeric" type="number" autoFocus min="100" step="1" required value={value} onChange={e=>write(e.target.value)}/>
    </label>
    <small>Соседняя опора останется на месте.</small>
    {error&&<div role="alert">{error}</div>}
    <div><button type="button" onClick={onClose}>Отмена</button><button type="submit">Применить</button></div>
   </form>
 </dialog>,document.body);
}

export default function PileDimensions({plan,foundation,selection,project,scale=1,rotation=0,onChange}){
 const [editing,edit]=useState(null);
 const measures=foundationDistances(plan,foundation,selection);
 return <g className="pile-dimensions" pointerEvents="none">
  {measures.map(m=>{
    const a=project(m.from.x,m.from.y),b=project(m.to.x,m.to.y);
    const length=Math.hypot(a.x-b.x,a.y-b.y);
    if(!length)return null;
    const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
    const w=length/scale;
    // Place opposite dimensions on opposite sides of the axis. Keep the
    // clickable areas clear of the centre even on a phone at fit-to-view.
    const offset=-22;
    const centre=Math.max(w/2,32);
    const mm=Math.round(m.meters*1000);
    const open=e=>{stop(e);edit(m);};
    const flip=Math.cos((angle+rotation)*Math.PI/180)<0?180:0;
    return <g key={m.side} transform={'translate('+a.x+' '+a.y+') rotate('+angle+') scale('+scale+')'}>
      <path d={'M0 0V'+offset+'H'+w+'V0 M-4 '+(offset+4)+'l8 -8 M'+(w-4)+' '+(offset+4)+'l8 -8'} stroke="#126097" strokeWidth="1.4" fill="none"/>
      <g transform={'translate('+centre+' '+offset+') rotate('+flip+')'} pointerEvents="all" role="button"
       tabIndex="0" aria-label={'Изменить размер '+mm+' мм'} onPointerDown={stop} onPointerUp={stop}
       onClick={open} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e);}}}>
       <rect x="-28" y="-16" width="56" height="32" fill="transparent"/>
       <rect className="distance-tag" x="-24" y="-11" width="48" height="22" rx="5" fill="white" stroke="#126097"/>
       <text x="0" y="4.3" textAnchor="middle" fontSize="12" fontWeight="700" fill="#084877">{mm}</text>
      </g>
    </g>;
  })}
  {editing&&<DistanceDialog measure={editing} row={selection.type==='pileRow'} onChange={onChange} onClose={()=>edit(null)}/>}
 </g>;
}
