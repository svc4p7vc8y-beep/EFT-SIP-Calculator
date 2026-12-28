import React, {useState} from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { NumberField, SelectField } from './ui.jsx';
import {newPlatformStair, platformStairPlacement, platformStairs, stairFootprint, stairIntersects, updatePlatformStair} from '../../calculations/platform-stairs.js';
import './platform-stairs.css';

const sides = {top:'Сверху',right:'Справа',bottom:'Снизу',left:'Слева'};
const options = Object.entries(sides).map(([value,label])=>({value,label}));
const number = n=>n.toLocaleString('ru-RU',{maximumFractionDigits:6});

export default function PlatformStairsEditor({platform, house, change, calculation, selectedId, onSelect, onRailing}) {
  const [localId, setLocalId] = useState('main');
  const flights = platformStairs(platform);
  const active = flights.find(s=>s.stairId===(selectedId || localId)) || flights[0];
  const select = id => { setLocalId(id); onSelect?.(id); };
  const next = newPlatformStair(platform,house,active?.stairId);
  const add = ()=>{
    if (!next) return;
    const id = flights.some(f=>f.stairId==='main') ? crypto.randomUUID() : 'main';
    change(p=>{
      if(id==='main') Object.assign(p,next);
      else p.additionalStairs = [...(p.additionalStairs || []), {...next,id}];
    });
    select(id);
  };
  const set = patch => {
    if(Object.keys(patch).every(key=>patch[key]===active[key])) return;
    change(p=>updatePlatformStair(p,active.stairId,patch));
  };
  const remove = ()=>{
    set({steps:0});
    select(flights.find(s=>s!==active)?.stairId);
  };
  const limit = active && platformStairPlacement(active).limit;
  const labor = platform.include!==false && calculation?.lines?.find(l=>l.id==="terrace:steps-work");
  const overlap = active && flights.some(f=>f!==active && stairIntersects(stairFootprint(f),stairFootprint(active)));
  return <div className="eft-flights">
    <div className="eft-flight-title">
      <strong>Лестницы · {flights.length}</strong>
      <b>{number(flights.reduce((total,s)=>total+s.area,0))} м²</b>
    </div>
    {flights.length>1 && <div className="eft-flight-tabs">
      {flights.map((f,i)=><button type="button" key={f.id} aria-pressed={active===f}
        onClick={()=>select(f.stairId)}>№{i+1} · {sides[f.stairSide]}</button>)}
    </div>}
    {active && <React.Fragment key={active.id}>
      <SelectField label="Сторона лестницы" value={active.stairSide} options={options}
        onChange={stairSide=>set({stairSide,stairOffset:0})}/>
      <div className="form-grid">
        <NumberField label="Ступени" suffix="шт" value={active.steps} min={1} max={200} step={1}
          onChange={v=>set({steps:Math.max(1,Math.round(v))})}/>
        <NumberField label="Ширина лестницы" suffix="м" value={active.stairWidth} min={.05} step={.05}
          max={platformStairPlacement(active).vertical?platform.h:platform.w} onChange={stairWidth=>set({stairWidth})}/>
        <NumberField label="Глубина ступени" suffix="м" value={active.tread} min={.01} step={.01} onChange={tread=>set({tread})}/>
        <NumberField label="Высота ступени" suffix="м" value={active.riser} min={.01} step={.01} onChange={riser=>set({riser})}/>
      </div>
      <NumberField label="Смещение от центра" suffix="м" value={active.stairOffset} min={-limit} max={limit} disabled={!limit}
        step={.05} onChange={stairOffset=>set({stairOffset})}/>
      <small>Площадь сверху · {number(active.stairWidth)} × {number(active.depth)} = <b>{number(active.area)} м²</b></small>
      {labor && <small>Изготовление · {number(labor.price)} ₽/{labor.unit}{labor.unit==='шт'?' · поштучный прайс':''}</small>}
      {overlap && <small role="alert">Лестницы пересекаются. Измените сторону или смещение. В смете учтены обе.</small>}
      {onRailing && <div className="eft-flight-tabs">{[0,1].map(side=>
        <button key={side} type="button" onClick={()=>onRailing(active.stairId,side)}>Ограждение {side?'справа':'слева'}</button>)}</div>}
    </React.Fragment>}
    <div className="eft-flight-actions">
      <button type="button" disabled={!next} onClick={add}><Plus size={16}/>Добавить лестницу</button>
      {active && <button type="button" aria-label="Удалить лестницу" title="Удалить лестницу" onClick={remove}><Trash2 size={18}/></button>}
    </div>
    {!next && <small>Нет свободного места. Сместите лестницу или уменьшите её ширину.</small>}
  </div>;
}
