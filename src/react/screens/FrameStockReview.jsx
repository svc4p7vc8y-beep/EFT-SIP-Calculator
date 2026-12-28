import {useMemo,useState} from 'react';
import {calculateProject} from '../calculations/estimate-engine.js';
import {applyStockRoute,boardStation,distinctJointPreview,longMemberPlans} from '../calculations/frame-stock-review.js';
import {plateAxisText} from '../calculations/wall-plate-stock.js';
import TailReview from './TailReview.jsx';
import PlateChoices from './PlateChoices.jsx';
import './frame-inspection.css';

function LongBoard({plan,settings,pending,update,project,calculation}){
  const [node,setNode]=useState(''),[checked,setChecked]=useState(false);
  const [preview,setPreview]=useState(null);
  const [choice,setChoice]=useState(0);
  const {item,reason,basis,options,layout}=plan;
  const route=options?.[choice]||plan.route;
  const selected={...plan,route};
  const overrides=route&&applyStockRoute(settings,selected,node,checked);
  const current=preview?.project===project&&preview.node===node?preview:null;
  function compare(){
    const memberOverrides=applyStockRoute(settings,selected,node||'Предпросмотр',true);
    if(!memberOverrides)return;
    try{
      const copy=structuredClone(project);
      copy.settings.productionCutting.memberOverrides=memberOverrides;
      const next=calculateProject(copy);
      const delta=next.totals.total-calculation.totals.total;
      const description=next.roof.stockWarning||!Number.isFinite(delta)?'Пересчёт недоступен. Проверьте закупку.':
        'Изменение сметы '+(delta>0?'+':'')+delta.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽. Итог '+Math.round(next.totals.total).toLocaleString('ru-RU')+' ₽.';
      setPreview({project,node,description,ok:!next.roof.stockWarning&&Number.isFinite(delta)});
    }catch{setPreview({project,node,description:'Проверьте параметры и раскрой. Смету пересчитать не удалось.'});}
  }
  return <details>
    <summary>{(item.plateAxes||item.frameAxes)?(item.axisBasis?item.name||item.material:'Мауэрлат')+' '+item.id:item.displayMark} · {item.surface} · {item.length} мм · {route?'есть вариант':'проверить опору'}</summary>
    <p>{item.material} · {item.profile} мм · {item.id.startsWith('platform:')?'сторона '+item.id.split(':').at(-1):item.id}</p>
    {reason?<p>{reason}</p>:<>
      <b>{basis}</b>
      {item.designedSplice&&<p className="roof-cost-warning">Проектная опора. Подтвердите всю цепочку опирания и крепёж до распила. {item.endCaution}</p>}
      <PlateChoices options={options} value={choice} onChange={n=>{
        setChoice(n);setPreview(null);setChecked(false);setNode('');
      }}/>
      {route.axes?.map(a=><p className="plate-axis" key={a.d}>{plateAxisText(a)}</p>)}
      {layout&&choice===0&&<p>Совместный подбор по сечению {item.profile} мм · {layout.bars} шт. × {layout.stock} мм.
        {' '}Остаток {layout.rest.toLocaleString('ru-RU')} мм. {layout.preliminary?'Задайте пропил и припуски для точной проверки.':
          'Пропил '+layout.kerf+' мм, припуск на торец '+layout.allowance+' мм.'}</p>}
      <p>От начала детали {route.stops.join(' / ')} мм{layout?' (до целого мм)':''}. Части {route.lengths.join(' + ')} мм до торцевого припуска.</p>
      <p>{layout?'Геометрический вариант. ':'Разметка по проекции. '}Сверьте фактическую площадку опирания, врезки и крепёж. После применения проверьте закупку.</p>
      <div className="frame-apply">
        <label>Рабочий узел<input value={node} onChange={e=>setNode(e.target.value)} placeholder="Лист и номер узла"/></label>
        <button type="button" className="button secondary" disabled={pending} onClick={compare}>Проверить изменение сметы</button>
        {current&&<b role="status">{current.description}</b>}
        <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> Стыки и опирание проверены конструктором</label>
        <button type="button" className="button secondary" disabled={!current?.ok||!overrides||pending} onClick={()=>current?.ok&&overrides&&!pending&&update({memberOverrides:overrides})}>Применить к {item.displayMark}</button>
      </div>
    </>}
  </details>;
}

export default function FrameStockReview({report,settings,pending,update,project,calculation}){
  const data=useMemo(()=>{
    if(!report?.bindingReview)return null;
    const plans=longMemberPlans(report);
    const packages=report.bindingReview.packages.filter(e=>e.shared.length&&!e.approved);
    const previews=packages.map(entry=>{
      const line=report.assembly.binding.find(b=>b.id===entry.id);
      const alt=distinctJointPreview(entry,line,report.assembly.piles,report.bindingReview.stock-2*Number(report.settings.endAllowanceMm||0));
      return {entry,line,alt};
    });
    return {plans,previews};
  },[report]);
  if(!data||(!data.plans.length&&!data.previews.length&&!report.rafterExtensions?.checks?.length&&!settings.rafterExtensions))return null;
  const {plans,previews}=data;
  return <section className="frame-joint-advice" aria-label="Разбор стыков">
    <strong>Доски и стыки · варианты раскроя</strong>
    <TailReview key={JSON.stringify(settings.rafterExtensions)} {...{report,settings,pending,update,project,calculation}}/>
    {previews.length>0&&<details>
      <summary>Обвязка · совпадений {previews.reduce((n,r)=>n+r.entry.shared.length,0)} · пакетов {previews.length}</summary>
      <p>В предложенной раскладке совпадают стыки досок 1 и 3. Во вкладке «Обвязка» можно проверить и подтвердить рабочий узел. Здесь показан второй вариант с разнесением на разные сваи.</p>
      <p>Примерка по серединам существующих пролётов. Дополнительные оси не добавлены в проект и смету. Конструктору нужно проверить расстояния между сваями, нагрузку и грунт. Все отметки от начала доски в мм.</p>
      {previews.map(({entry,line,alt})=><details key={entry.signature}>
        <summary>{entry.id} · совпадений {entry.shared.length}{alt?' · вариант без совпадений':''}</summary>
        {entry.shared.map(d=><p key={d}>{d} мм · ось X / Y {boardStation(line,d).join(' / ')}</p>)}
        {alt?<><b>Вариант для проверки · дополнительных опор {alt.added.length}</b>
          {alt.added.map(p=><p key={p.d}>Новая ось X / Y {p.axis.join(' / ')} мм</p>)}
          {alt.rows.map((stops,i)=><div key={i}>Доска {i+1} · стыки {stops.join(' / ')}</div>)}
        </>:<p>Проверьте опоры и ручные отметки. Разнесение на пробных осях не предложено.</p>}
      </details>)}
    </details>}
    {plans.length>0&&<details>
      <summary>Длинные детали без обвязки · {plans.length} · с вариантом {plans.filter(p=>p.route).length}</summary>
      <p>Без варианта показаны первыми. Ручные стыки можно задать в разделе «Длинные детали и проектные стыки». Длина заготовки по настройке {report.settings.stockLengthMm} мм.</p>
      {plans.slice().sort((a,b)=>Number(!!a.route)-Number(!!b.route)).map(plan=><LongBoard key={plan.item.key+JSON.stringify([plan.options||plan.route,plan.layout])} {...{plan,settings,pending,update,project,calculation}}/>)}
    </details>}
  </section>;
}
