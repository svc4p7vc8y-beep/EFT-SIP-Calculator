import {useState} from 'react';

const metres=mm=>(mm/1000).toLocaleString('ru-RU',{maximumFractionDigits:3})+' м';

function PackageJoints({entry,settings,pending,update}){
  const [node,setNode]=useState('');
  function apply(){
    if(!node.trim()||pending)return;
    const memberOverrides={...settings.memberOverrides};
    for(const {key,stops} of entry.options){
      const previous=memberOverrides[key]||{};
      if(previous.stockBreaksMm)continue;
      memberOverrides[key]={...previous,stockBreaksMm:stops.join(' '),nodeRef:node.trim()};
    }
    update({memberOverrides});
    setNode('');
  }
  return <details>
    <summary>{entry.id} · вариантов {entry.options.length} · задано {entry.confirmed.length}{entry.issues.length?' · проверить '+entry.issues.length:''}</summary>
    {entry.issues.map((message,i)=><p key={i} style={{color:'#903a14'}}>{message}</p>)}
    {entry.confirmed.map(row=><p key={row.id}>{row.id} · задано {row.stops.join(' / ')} мм</p>)}
    {entry.options.map(row=><p key={row.id}>{row.id} · предложение {row.stops.join(' / ')} мм</p>)}
    {entry.options.length>0&&<fieldset disabled={pending}>
      <label>Рабочий узел по проекту<input value={node} onChange={event=>setNode(event.target.value)} placeholder="Обозначение узла"/></label>
      <button type="button" className="button secondary" disabled={!node.trim()} onClick={apply}>Применить предложенные стыки {entry.id}</button>
    </fieldset>}
  </details>;
}

export default function BindingReview({review,settings,pending,update}){
  if(!review?.total||!review.axis)return null;
  const {axis,total,difference,conflicts,packages}=review;
  const count=conflicts.length+packages.reduce((n,p)=>n+p.issues.length,0);
  return <details className="binding-rule-check">
    <summary>Обвязка · по осям {metres(axis)} · детали {metres(total)} · разница {difference>0?'+':''}{metres(difference)}{count?' · проверить '+count:''}</summary>
    <p>Закупка в смете рассчитана по осям. Длины деталей учитывают торцы пакетов до припусков и распила.</p>
    {conflicts.length>0&&<><strong>Пересечения пакетов</strong>
      {conflicts.map(c=><div key={c.ids.join('/')}>{c.ids.join(' и ')} · {c.sizes.map(Math.round).join(' × ')} мм</div>)}
      {conflicts.some(c=>c.platform)&&<p>Проверьте общие стороны в разделе «Параметры дома → Фундамент → Совместить опоры террас». Ручные оси проверьте на плане.</p>}
    </>}
    {packages.length>0&&<>
      <h3>Стыки над опорами · хлыст {metres(review.stock)}</h3>
      <p>Отметки от начала доски. Для соседних досок предложены разные опоры. Ориентир для составных прогонов — СП 31-105-2002, п. 6.2.6. Решение для обвязки требует проверки конструктором. В раскрой попадут только заданные стыки с рабочим узлом.</p>
      {packages.map(entry=><PackageJoints key={entry.id} entry={entry} settings={settings} pending={pending} update={update}/>)}
    </>}
  </details>;
}
