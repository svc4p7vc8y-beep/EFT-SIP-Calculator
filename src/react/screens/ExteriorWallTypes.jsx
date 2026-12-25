import React from 'react';
import { boundsOf, houseContourPoints, retainedWalls } from '../planner/geometry.js';
import { existingWallEdge } from '../planner/existing-building.js';
import './exterior-wall-types.css';

export default function ExteriorWallTypes({plan,floor,enabled,onChange,estimate}){
  if(!plan||plan.house?.contourDefined===false)return null;
  const points=houseContourPoints(plan),box=boundsOf(points);
  const k=Math.min(236/(box.w||1),134/(box.h||1));
  const x=p=>142+(p.x-box.x-box.w/2)*k,y=p=>90+(p.y-box.y-box.h/2)*k;
  const selected=new Set(plan.coldWallIndices||[]);
  const edges=points.map((a,i)=>{
    const b=points[(i+1)%points.length];
    return {a,b,i,existing:existingWallEdge(plan,a,b),cold:selected.has(i),length:Math.hypot(b.x-a.x,b.y-a.y)};
  });
  const editable=edges.filter(e=>!e.existing);
  const count=editable.filter(e=>e.cold).length;
  const choose=i=>{
    if(selected.has(i))selected.delete(i);else selected.add(i);
    onChange([...selected].sort((a,b)=>a-b));
  };
  return <details className="exterior-wall-types">
    <summary>Наружные стены · {floor} эт.
      <small>{count?'Каркас + ОСБ · '+count+' из '+editable.length:'Все стены из СИП'}</small>
    </summary>
    <div className="exterior-wall-picker">
      <p>Нажмите на сторону дома или строку в списке, чтобы сменить тип стены.</p>
      <svg viewBox="0 0 284 180" aria-label="Схема наружных стен">
        <polygon points={points.map(a=>[x(a),y(a)].join(',')).join(' ')} fill="#f3f7ef"/>
        {retainedWalls(plan).map(({a,b,from})=><line key={from} x1={x(a)} y1={y(a)} x2={x(b)} y2={y(b)} stroke="#416442" strokeWidth="3" strokeDasharray="4 3"/>)}
        {edges.map(({a,b,i,existing,cold})=>{
          const color=existing?'#adb7b0':cold?'#aa510e':'#246340';
          return <g key={i} onClick={existing?undefined:()=>choose(i)} style={{cursor:existing?'default':'pointer'}}>
            <line x1={x(a)} y1={y(a)} x2={x(b)} y2={y(b)} stroke={color} strokeWidth="5"/>
            <line x1={x(a)} y1={y(a)} x2={x(b)} y2={y(b)} stroke="transparent" strokeWidth="28"/>
            {!existing&&<g transform={'translate('+((x(a)+x(b))/2)+' '+((y(a)+y(b))/2)+')'}>
              <circle r="12" fill={color} stroke="white" strokeWidth="1.5"/>
              <text textAnchor="middle" y="4" fill="white" fontSize="12" fontWeight="700">{i+1}</text>
            </g>}
          </g>;
        })}
      </svg>
      <div className="exterior-wall-all">
        <button type="button" disabled={!count} onClick={()=>onChange([])}>Все СИП</button>
        <button type="button" disabled={count===editable.length} onClick={()=>onChange(editable.map(e=>e.i))}>Все каркасные</button>
      </div>
      {editable.map(({i,cold,length})=><button type="button" key={i} aria-pressed={cold} onClick={()=>choose(i)}>
        <b>№ {i+1}</b><span>{Math.round(length*1000).toLocaleString('ru-RU')} мм</span>
        <strong>{cold?'Каркас + ОСБ':'СИП '+Math.round((plan.wallThickness||.174)*1000)}</strong>
      </button>)}
      <p>Каркас 50×150 мм, шаг до 625 мм. Снаружи один слой ОСБ-3 12 мм. Без утепления. Пол, потолок и кровля настраиваются отдельно.</p>
      {!!count&&<p>Монтаж ориентировочно по расценкам ЭФТ для перегородки 50×150 и укладки ОСБ. Узлы и сечения требуют проверки.</p>}
      {!enabled&&<p role="alert">Наружные стены выключены в составе расчёта.</p>}
      {!!estimate?.blocked?.length&&<p role="alert">Проверьте проёмы в раскрое. Каркас не рассчитан для {estimate.blocked.join(', ')}.</p>}
      {!!plan.coldDividers?.length&&<p>Пунктиром отмечена сохранённая СИП-стена между домом и пристройкой.</p>}
    </div>
  </details>;
}
