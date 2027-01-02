import {useState} from 'react';
import {calculateProject} from '../calculations/estimate-engine.js';
import {setSupportLayout} from '../calculations/support-splices.js';
import './support-layout.css';

const money=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽';
const options=[['ridge','Конёк Б · автоподбор стыков вразбежку'],['ceiling','Потолок А · балка на двух стойках'],['plates','Мауэрлаты · цельные соединители стен']];
function Results({plan}){
  const info=plan?.supportLayout;
  if(!info)return null;
  const timber=plan.groups?.find(g=>g.catalogId==='MAT-018');
  const ridge=info.parts.filter(t=>t.group==='КН');
  return <>
    {info.warnings.map((t,i)=><div key={i} className="sl-warning">{t}</div>)}
    {ridge.length>0&&<div className="sl-ridge">
      <strong>Конёк Б · разбежка {info.ridgeStaggerMm} мм</strong>
      <div>Две поперечины и две стойки держат общую балку под стыками.</div>
      <small>Брус 100×150 мм · {ridge.length} деталей · {ridge.reduce((sum,t)=>sum+t.length,0)} мм</small>
      {timber&&ridge.every(t=>timber.bars.some(b=>b.parts.some(p=>p.id===t.id)))?
        <small>Общий раскрой 100×150 · {timber.count} шт. по 6 м. {timber.missing?'Проверьте дефицит в смете.':timber.additional?'Доплата за брус по всему проекту '+money(timber.amount):'В пределах закупки по смете.'}</small>:
        <div className="sl-warning">Проверьте учёт опор в закупке бруса 100×150 мм.</div>}
      <small>В 3D откройте «Стыки». Оранжевые точки показывают места соединений.</small>
    </div>}
    {info.headers?.length>0&&<div>
      <strong>Усиление под потолочными пакетами</strong>
      {info.headers.map(h=><div className="sl-axis" key={h.openingId+'-'+h.member}>
        <b>{h.name}</b> · {h.member}
        <small>3 × 50×150 мм · длина {h.length} мм · опирание по {h.bearing} мм</small>
        <small>{h.marks.join(', ')} · {h.estimated?'в смете':'проверить включение в смету'}</small>
      </div>)}
      <small>В 3D нажмите «Перемычки». Сечение и крепёж требуют проверки конструктором.</small>
    </div>}
    {info.axes.length>0&&<details open>
      <summary>Предложенные стыки · {info.axes.length}</summary>
      {info.axes.map(m=><div className="sl-axis" key={m.id}>
        <strong>{m.id==='КР-КН1-1'?'Верхний ряд':m.id==='КР-КН2-1'?'Нижний ряд':m.id} · {m.stop} + {m.length-m.stop} мм</strong>
        <small>Опора {m.stud} · {m.axis.map((x,i)=>'XYZ'[i]+' '+Math.round(x)).join(' / ')} мм</small>
      </div>)}
    </details>}
    {info.splines.map(row=><div key={row.plate}>{row.plate} · {row.from.join(' + ')} → цельный соединитель {row.length} мм</div>)}
    {info.parts.length>0&&<details><summary>Дополнительные опоры · {info.parts.length} деталей</summary>
      {info.parts.map(t=><div key={t.id} className="sl-axis">{t.id} · {t.name} · {t.length} мм</div>)}
    </details>}
  </>;
}

export default function SupportLayout({project,calculation,commit,pending=false}){
  const saved=project.settings.productionCutting.supportLayout;
  const plan=calculation.commonStock;
  const audit=plan?.ridgeAudit;
  const [draft,setDraft]=useState(null);
  const active=draft?.project===project?draft:null;
  if(!audit&&!saved&&!plan?.supportLayout)return null;
  function preview(mode,remove){
    try{
      const copy=setSupportLayout(structuredClone(project),mode,remove);
      const next=calculateProject(copy);
      if(next.commonStock?.error)throw new Error(next.commonStock.error);
      setDraft({project,mode,remove,plan:next.commonStock,diff:next.totals.total-calculation.totals.total,
        total:next.totals.total,audit:next.commonStock?.ridgeAudit});
    }catch(e){setDraft({project,error:e.message})}
  }
  const current=active&&!active.error?active:null;
  return <details className="support-layout">
    <summary>Опоры и стыки · 6 м{audit?.delta?' · расхождение '+audit.delta+' мм':''}</summary>
    <div className="sl-form">
      {audit&&<div>Конёк {audit.planned} мм · крайние стропила {audit.measured} мм</div>}
      {calculation.roof.ridgeAdjustment&&<div>Автоматически убрана добавка 1 м. Длина конька совпадает с расстоянием между крайними стропилами. Свесы сохранены.</div>}
      {(calculation.roof.ridgeAdjustment||project.settings.roof.keepRidgeExtra)&&<label>
        <input type="checkbox" checked={!!project.settings.roof.keepRidgeExtra}
          onChange={e=>{const keep=e.target.checked;commit(next=>{next.settings.roof.keepRidgeExtra=keep;return next;});}}/>
        Сохранить заданную добавку к длине конька
      </label>}
      {audit?.correctable&&<div className="sl-warning">В длину добавлен 1 м сверх торцевых свесов. Проверьте, нужен ли вынос. При удалении пересчитаются кровля, покрытие и работы.</div>}
      <div>Схемы А и Б для прямоугольного одноэтажного дома. Сваи и проёмы остаются на месте. Перед сборкой согласуйте рабочие узлы, крепёж и путь нагрузки до основания.</div>
      <div>Опоры 100×150 мм · предварительно, в общем раскрое. Работа и крепёж отдельно не добавлены. Стойка в проходе и примыкание к перегородке требуют проверки.</div>
      {!current&&<button type="button" className="button secondary" disabled={pending} onClick={()=>preview({...saved,ridge:saved?.ridge!==false},false)}>Настроить автоподбор и проверить стоимость</button>}
      {active?.error&&<div role="alert">{active.error}</div>}
      {current&&<>
        {audit?.correctable&&<label><input type="checkbox" checked={current.remove} onChange={e=>preview(current.mode,e.target.checked)}/>Убрать добавку 1 м, сохранить свесы</label>}
        {options.map(([key,label])=><label key={key}><input type="checkbox" checked={!!current.mode[key]} onChange={e=>preview({...current.mode,[key]:e.target.checked},current.remove)}/>{label}</label>)}
        {current.mode.ceiling&&<label><input type="checkbox" checked={current.mode.ceilingHeaders!==false} onChange={e=>preview({...current.mode,ceilingHeaders:e.target.checked},current.remove)}/>Усилить окна и двери под пакетами потолка А</label>}
        <strong role="status">Предпросмотр · {current.diff>0?'+':''}{money(current.diff)} · итог {money(current.total)}</strong>
        {current.audit&&<div>Длина конька после подбора · {current.audit.planned} мм</div>}
      </>}
      <Results plan={current?current.plan:plan}/>
      {current&&<div className="sl-actions">
        <button type="button" className="button primary" disabled={pending} onClick={()=>{commit(next=>setSupportLayout(next,current.mode,current.remove));setDraft(null)}}>Применить без разрешения распила</button>
        <button type="button" className="button secondary" onClick={()=>setDraft(null)}>Отмена</button>
      </div>}
      {(saved||plan?.supportLayout?.axes.length>0)&&<span>Для подтверждения рабочих узлов откройте настройки раскроя → «Доски и стыки» → «Длинные детали без обвязки».</span>}
    </div>
  </details>;
}
