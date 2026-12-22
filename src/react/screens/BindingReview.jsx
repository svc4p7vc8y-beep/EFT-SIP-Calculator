import {useState} from 'react';
import {bindingJointOverrides} from '../calculations/binding-review.js';

const metres=mm=>(mm/1000).toLocaleString('ru-RU',{maximumFractionDigits:3})+' м';

function PackageJoints({entry,settings,pending,update}){
  const [node,setNode]=useState(''),[checked,setChecked]=useState(false);
  const rows=[...entry.confirmed,...entry.options].sort((a,b)=>a.ply-b.ply);
  const length=rows[0]?.lengths.reduce((sum,n)=>sum+n,0);
  function apply(){
    const memberOverrides=bindingJointOverrides(settings.memberOverrides,entry,node,checked);
    if(!memberOverrides||pending)return;
    update({memberOverrides});
    setNode('');setChecked(false);
  }
  return <details>
    <summary>{entry.id} · {length?metres(length):'проверить'}{entry.shared.length?' · совпадений '+entry.shared.length:''}{entry.approved?' · узел подтверждён':entry.requiresReview?' · нужен узел':entry.blocked?' · проверить':entry.options.length?' · предложение':' · задано'}</summary>
    {entry.issues.map((message,i)=><p key={i} style={{color:'#903a14'}}>{message}</p>)}
    {entry.shared.length>0&&<p style={{background:'#fff2d6',color:'#733700',padding:8,borderRadius:6}}>
      На {entry.shared.join(' / ')} мм совпадают стыки досок 1 и 3. Доска 2 непрерывна в этих местах.
      {' '}В одном сечении стыкуются две доски из трёх. Для такого соединения нужна отдельная проверка конструктора.
    </p>}
    {rows.map(row=><div key={row.id} style={{padding:'6px 0',borderBottom:'1px solid #d5dfd4'}}>
      <b>{row.id}</b> · {entry.options.includes(row)?'предложение':'введено'} · длины {row.lengths.join(' + ')} мм
      <div style={{display:'flex',margin:'5px 0',gap:2}} aria-hidden="true">
        {row.lengths.map((n,i)=><span key={i} style={{flex:n+' 1 0',height:12,background:'#c5ddbd',borderLeft:i?'3px solid '+(entry.shared.includes(row.stops[i-1])?'#bb5105':'#20583e'):''}}/>)}
      </div>
      Стыки от начала доски {row.stops.map((d,i)=><span key={d}>{i?' / ':''}{entry.shared.includes(d)?<b style={{color:'#a04308'}}>{d}</b>:d}</span>)} мм
    </div>)}
    {!entry.blocked&&(entry.options.length>0||entry.requiresReview)&&<fieldset disabled={pending}>
      <label>Рабочий узел по проекту<input value={node} onChange={event=>setNode(event.target.value)} placeholder="Обозначение узла"/></label>
      {entry.requiresReview&&<label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> Подтверждаю, что совпадения стыков крайних досок проверены конструктором и предусмотрены рабочим узлом {entry.id}</label>}
      <button type="button" className="button secondary" disabled={!node.trim()||(entry.requiresReview&&!checked)} onClick={apply}>Применить стыки {entry.id}</button>
    </fieldset>}
  </details>;
}

export default function BindingReview({review,settings,pending,update}){
  if(!review?.total||!review.axis)return null;
  const {axis,total,difference,conflicts,packages}=review;
  const count=conflicts.length+packages.reduce((n,p)=>n+p.issues.length+Number(p.requiresReview),0);
  return <details className="binding-rule-check">
    <summary>Обвязка · по осям {metres(axis)} · детали {metres(total)} · разница {difference>0?'+':''}{metres(difference)}{count?' · проверить '+count:''}</summary>
    {review.budget&&<aside>
      <b>Смета · {review.budget.count} досок по 6 м</b>
      <p>По осям {review.budget.axes} шт. По раскладке {review.budget.cut} шт. Для закупки взято большее количество.</p>
      {review.budget.preliminary&&<p>Предварительно. Проверьте узлы, припуски, пропил и пересечения до заказа.</p>}
      {review.budget.unresolved>0&&<strong>Без схемы стыков зарезервировано {review.budget.unresolved} шт. Точное количество требует проверки.</strong>}
      {review.budget.issues.map((m,i)=><p key={i}>{m}</p>)}
    </aside>}
    {review.purchase&&<p><b>Доски 6 м · по осям {review.purchase.axes} шт. · по картам {review.purchase.cut} шт.</b>
      {review.purchase.cut>(review.budget?.count??review.purchase.axes)&&<strong style={{color:'#903a14'}}> Дополнительно по картам {review.purchase.cut-(review.budget?.count??review.purchase.axes)} шт.</strong>}
      {review.purchase.preliminary&&' Предварительно. Укажите пропил и припуск торца.'}
    </p>}
    {conflicts.length>0&&<><strong>Пересечения пакетов</strong>
      {conflicts.map(c=><div key={c.ids.join('/')}>{c.ids.join(' и ')} · {c.sizes.map(Math.round).join(' × ')} мм</div>)}
      {conflicts.some(c=>c.platform)&&<p>Проверьте общие стороны в разделе «Параметры дома → Фундамент → Совместить опоры террас». Ручные оси проверьте на плане.</p>}
    </>}
    {packages.length>0&&<>
      <h3>Стыки над опорами · хлыст {metres(review.stock)}</h3>
      <p>Отметки от начала доски. Для соседних досок предложены разные опоры. Ориентир для составных прогонов — СП 31-105-2002, п. 6.2.6. При трёх досках ориентир допускает стык одной доски в сечении. Совпадения крайних стыков выделены оранжевым. В раскрой попадут только заданные стыки с рабочим узлом.</p>
      {packages.map(entry=><PackageJoints key={entry.id+entry.signature+entry.approved} entry={entry} settings={settings} pending={pending} update={update}/>)}
    </>}
  </details>;
}
