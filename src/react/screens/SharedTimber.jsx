import {useState} from 'react';
import './shared-timber.css';

const n=value=>Number(value).toLocaleString('ru-RU',{maximumFractionDigits:4});
const ids=bar=>bar.parts.map(p=>p.id+' · '+n(p.length)).join('  +  ');

function download(plan){
  const rows=[['Расчёт закупки, не для распила','Сечение по модели, мм','Артикул','Хлыст','Деталь','Начало, мм','Длина, мм','Остаток на хлыст, мм','Статус']];
  for(const g of plan.groups){
    g.bars.forEach((bar,i)=>bar.parts.forEach((p,j)=>rows.push([g.name,g.profile,g.catalogId,i+1,p.id,p.start,p.length,j?'':6000-bar.used,p.proposed?'Вариант стыка на опоре. Согласовать узел':'По ведомости'])));
    if(g.hold)rows.push([g.name,g.profile,g.catalogId,'Резерв × '+g.hold,'Потолок','','','','Сохранить до утверждения стыков']);
    for(const p of g.pending)rows.push([g.name,g.profile,g.catalogId,'Резерв × '+p.count,p.id,'',p.length,'','Нет согласованного стыка. Не пилить']);
  }
  const cell=v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
  const csv=rows.map(row=>row.map(cell).join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='ЭФТ-раскрой-6000.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export default function SharedTimber({plan,pending}){
  const [active,setActive]=useState('');
  if(!plan||!plan.groups.length&&!plan.warnings.length)return null;
  const group=plan.groups.find(g=>g.catalogId===active)||plan.groups.find(g=>g.missing||g.additional)||plan.groups[0];
  const amount=plan.groups.reduce((s,g)=>s+g.amount,0);
  const held=plan.groups.reduce((s,g)=>s+g.pending.length,0);
  return <details className="shared-timber" open>
    <summary>Общий раскрой · 6 м {amount>0&&<strong>В смете +{n(amount)} ₽</strong>}</summary>
    {pending&&<p>Пересчёт…</p>}
    {plan.warnings.map((w,i)=><p className="stock-caution" key={i}>{w}</p>)}
    {group&&<>
      <p>Весь проект. Остатки расходуются внутри одного артикула. Пропил {n(plan.kerf)} мм, {plan.trim?'торцовка '+n(plan.trim)+' мм на хлыст':'припуск '+n(plan.allowance)+' мм на торец детали'}.{plan.preliminary?' Для незаданных полей взяты предварительные значения.':''}</p>
      <div className="stock-types">{plan.groups.map(g=><button key={g.catalogId} type="button" aria-pressed={group===g} onClick={()=>setActive(g.catalogId)}>
        <b>{g.profile} мм</b><small>{g.catalogId} · {g.count} шт.</small>
        {g.additional>0&&<strong>+{n(g.amount)} ₽</strong>}
        {!!g.reserve&&<span>Резерв {g.reserve}</span>}
      </button>)}</div>
      <h3>{group.name}</h3>
      {group.orderProfile!==group.profile&&<p>В модели {group.profile} мм. Для закупки по прайсу {group.orderProfile} мм.</p>}
      <dl>{[['В смете до добора',group.qty/group.each],['На карте',group.bars.length],['В резерве',group.reserve],['Всего нужно',group.count],['Добавлено',group.additional/group.each]].map(([label,v])=><div key={label}><dt>{label}</dt><dd>{n(v)} шт.</dd></div>)}</dl>
      {group.additional>0&&<p>Добор в смете <b>{n(group.additional)} {group.unit} · {n(group.amount)} ₽</b></p>}
      {group.hold>0&&<p className="stock-caution">Дополнительный резерв до согласования потолочной балки и стыков · {group.hold} шт. Остатки заранее не зачтены.</p>}
      {!!group.pending.length&&<div className="stock-caution"><b>Не распиливать до согласования опор</b>
        {group.pending.map(p=><div key={p.id}>{p.id} · {n(p.length)} мм → {p.count} шт. без зачёта остатков</div>)}</div>}
      {!!group.proposed.length&&<details><summary>Предложенные стыки на опорах · {group.proposed.length}</summary>
        <p>От начала детали, мм. Для распила подтвердите рабочие узлы в редакторе. Совпадения крайних досок требуют отдельной проверки.</p>
        {group.proposed.map(p=><div key={p.id}>{p.id} · {p.lengths.join(' + ')} · оси {p.stops.join(' / ')}{p.stops.some(d=>p.shared?.includes(d))?' · совпадение':''}</div>)}
      </details>}
      <details key={group.catalogId}><summary>Распределение по хлыстам · {group.bars.length}</summary>
        <p>Предварительная карта закупки. Утверждённые детали смотрите в «Картах хлыстов».</p>
        {group.bars.map((b,i)=><div className="stock-row" key={i}>
          <b>№{i+1}</b> {ids(b)}
          <div className="stock-track">{b.parts.map((p,j)=><i key={j} className={p.proposed?'stock-draft':''} style={{left:p.start/60+'%',width:p.length/60+'%'}}/>)}</div>
          Остаток {n(6000-b.used)} мм{b.parts.some(p=>p.proposed)?' · есть несогласованный стык':''}
        </div>)}
      </details>
      <p>Без решения по стыкам · {held} дет. Резерв учитывается только при закупке. Расход на усиление уточняется отдельно.</p>
      <button type="button" disabled={pending} onClick={()=>download(plan)}>Скачать карту закупки CSV</button>
    </>}
  </details>;
}
