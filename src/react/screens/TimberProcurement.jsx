import {useMemo,useState,useEffect} from 'react';
import SharedTimber from './SharedTimber.jsx';
import {Printer,Download,Send} from 'lucide-react';
import {useProject} from '../state/ProjectContext.jsx';
import {normalizeTimberProcurement} from '../state/timber-procurement.js';
import {timberProcurement} from '../calculations/timber-procurement.js';
import {timberOrderCsv,timberOrderDocument} from '../export/timber-procurement.js';
import '../styles/timber-procurement.css';
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n||0);
const fmt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:6}).format(n||0);
function Draft({value,onCommit,label,min=0,integer=false}) {
  const [draft,setDraft]=useState(String(value??''));useEffect(()=>setDraft(String(value??'')),[value]);
  return <label>{label}<input type="number" aria-label={label} min={min} step={integer?1:'any'} value={draft} onChange={e=>setDraft(e.target.value)} onBlur={()=>{if(draft!==String(value??''))onCommit(draft===''?0:Number(draft));}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>;
}
function save(file){const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
import {longMemberPlans} from '../calculations/frame-stock-review.js';
import {plateAxisText} from '../calculations/wall-plate-stock.js';

export default function TimberProcurement({project,calculation,report,source='estimate',layers=null,pending=false,onReview,onBoard}) {
  const {commit}=useProject();
  const [selected,setSelected]=useState(null),[notice,setNotice]=useState('');
  const register=useMemo(()=>timberProcurement(project,calculation,report,{source,layers}),[project,calculation,report,source,layers]);
  const plates=useMemo(()=>source==='cutting'&&report?.unplacedMembers?.some(m=>m.plateAxes||m.frameAxes)
    ?new Map(longMemberPlans(report).filter(p=>p.item.plateAxes||p.item.frameAxes).map(p=>[p.item.id,p])):new Map(),[report,source]);
  const settings=register.settings,title=project.meta.projectName||project.meta.projectNum||'Домокомплект';
  const rows=register.rows.filter(r=>selected==null||selected.includes(r.id));
  const chosen={...register,rows,totalLengthM:rows.reduce((n,r)=>n+r.lengthM,0),totalVolumeM3:rows.reduce((n,r)=>n+r.volumeM3,0),totalPieces:rows.reduce((n,r)=>n+r.pieces,0),orderLengthM:rows.reduce((n,r)=>n+r.orderLengthM,0),orderVolumeM3:rows.reduce((n,r)=>n+r.orderVolumeM3,0),totalAmount:rows.reduce((n,r)=>n+(r.amount||0),0)};
  const details={title,customer:settings.customer||project.meta.customer||'',recipient:settings.recipient,note:settings.note,showPrices:settings.showPrices};
  const update=patch=>commit(next=>{next.settings.productionCutting.timberProcurement=normalizeTimberProcurement({...settings,...patch});return next;});
  const recipe=(key,patch)=>{setSelected(null);update({recipes:{...settings.recipes,[key]:{...register.compositions.find(c=>c.key===key)?.recipe,...patch}}});};
  const filename=`${title}-доска`.replace(/[<>:"/\\|?*]/g,'-');
  const file=()=>new File([timberOrderDocument(chosen,details)],`${filename}.html`,{type:'text/html;charset=utf-8'});
  const print=()=>{setNotice('');const target=window.open('','_blank');if(!target){setNotice('Разрешите окно печати и повторите.');return;}target.document.open();target.document.write(timberOrderDocument(chosen,details));target.document.close();const button=target.document.createElement('button');button.textContent='Печать / Сохранить PDF';button.onclick=()=>{target.focus();target.print();};target.document.body.prepend(button);target.document.fonts?.ready.then(()=>{target.focus();target.print();});};
  const share=async()=>{setNotice('');const f=file();try{if(navigator.canShare?.({files:[f]}))await navigator.share({files:[f],title:`${title} · Закупка доски`});else{save(f);setNotice('Ведомость скачана. Её можно прикрепить к письму или сообщению поставщику.');}}catch(e){if(e.name!=='AbortError')setNotice('Отправка недоступна. Скачайте ведомость и прикрепите её к сообщению.');}};
  return <section className="timber-procurement" aria-label="Ведомость закупки доски">
    <header><div><h2>Доска и брус для закупки</h2><p>{source==='cutting'?'По картам раскроя: полные размещённые хлысты, без дополнительного сметного запаса. Для общего заказа выберите охват «Весь проект»; ведомости отдельных конструкций с общими хлыстами не суммируются.':'По смете: закупочные количества с её запасом и ручными изменениями.'} Пакеты раскрыты на доски; стоимость сметы не меняется.</p></div></header>
    <SharedTimber plan={calculation?.commonStock} pending={pending}/>
    {source==='cutting'&&register.detailRows?.length?<details className="timber-compositions" open><summary>Пиломатериал конструкции · чистые детали</summary><p>Включает все детали выбранного охвата, в том числе длиннее заготовки. Закупочные хлысты показаны ниже отдельно; эти итоги не складываются.</p><div className="timber-order-table"><table><thead><tr><th>Материал</th><th>Сечение, мм</th><th>Деталей</th><th>Пог. м</th><th>м³</th></tr></thead><tbody>{register.detailRows.map(r=><tr key={r.id}><td>{r.name}</td><td>{r.profile}</td><td>{r.qty}</td><td>{fmt(r.lengthM)}</td><td>{fmt(r.volumeM3)}</td></tr>)}</tbody></table></div></details>:null}
    <details className="timber-order-meta"><summary>Кто заказывает и кому отправить</summary><div><label>Кто заказывает<input aria-label="Кто заказывает" defaultValue={details.customer} key={`customer:${details.customer}`} onBlur={e=>{if(e.target.value!==settings.customer)update({customer:e.target.value});}}/></label><label>Поставщик / получатель<input aria-label="Поставщик / получатель" defaultValue={settings.recipient} key={`recipient:${settings.recipient}`} onBlur={e=>{if(e.target.value!==settings.recipient)update({recipient:e.target.value});}}/></label><label>Примечание к заказу<textarea aria-label="Примечание к заказу" defaultValue={settings.note} key={`note:${settings.note}`} onBlur={e=>{if(e.target.value!==settings.note)update({note:e.target.value});}}/></label></div></details>
    <div className="timber-order-options"><label className="timber-show-prices"><input type="checkbox" checked={settings.showPrices} onChange={e=>update({showPrices:e.target.checked})}/>Показывать цены в ведомости</label>{source!=='cutting'?<Draft label="Длина заготовки для закупки, м" value={settings.stockLengthM} min={0.1} onCommit={stockLengthM=>update({stockLengthM})}/>:null}</div><p>Заказ округляется вверх до целых заготовок отдельно по сечению, длине и цене. Потребность: {fmt(chosen.totalLengthM)} пог. м / {fmt(chosen.totalVolumeM3)} м³. Количества и цены исходной сметы сохраняются.</p><div className="timber-order-actions"><button disabled={pending||!rows.length} onClick={print}><Printer size={16}/>Печать / PDF</button><button disabled={pending||!rows.length} onClick={()=>save(new File([timberOrderCsv(chosen,details)],`${filename}.csv`,{type:'text/csv;charset=utf-8'}))}><Download size={16}/>CSV</button><button disabled={pending||!rows.length} onClick={()=>save(file())}><Download size={16}/>Ведомость</button><button disabled={pending||!rows.length} onClick={share}><Send size={16}/>Отправить</button></div>
    {notice?<p role="status">{notice}</p>:null}
    {register.warnings.map(w=><p role="alert" key={w}>{w}</p>)}
    {register.unplacedMembers?.length?<details className="timber-unresolved" open><summary>Не помещаются в заготовку · {register.unplacedMembers.length}</summary><p>Эти детали есть в конструкции, но не включены в размещённые хлысты и итоги заказа ниже. Задайте длинную заготовку либо проектные стыки в свойствах детали.</p>{register.unplacedMembers.map(m=>{
      const plate=plates.get(m.id);
      return <div key={m.id}>
        <p>{plate?m.id+' · ':''}{onBoard?<button onClick={()=>onBoard(m.id)}>{m.mark||m.id} · 3D</button>:m.mark||m.id} · {m.name} · {m.profile} мм · {fmt(m.lengthMm/1000)} пог. м · {fmt(m.volumeM3)} м³</p>
        {plate?.route?<p>Вариант до согласования узла · {plate.route.lengths.join(' + ')} мм
          {plate.route.axes.map(axis=><span key={axis.d}><br/>{plateAxisText(axis)}</span>)}</p>:plate&&<p>{plate.reason}</p>}
      </div>;
    })}
    {onReview&&register.unplacedMembers.some(m=>plates.has(m.id))&&<button type="button" disabled={pending} onClick={onReview}>Настройки производства · варианты стыков</button>}</details>:null}
    <div className="timber-order-summary"><b>Заготовки: {fmt(chosen.totalPieces)} шт.</b><b>Заказ: {fmt(chosen.orderLengthM)} пог. м</b><b>Объём: {fmt(chosen.orderVolumeM3)} м³</b>{settings.showPrices?<b>Сумма позиций с ценой: {money(chosen.totalAmount)} ₽</b>:null}</div>
    <div className="timber-order-table"><table><thead><tr><th><input type="checkbox" aria-label="Включить все доски" checked={register.rows.length>0&&rows.length===register.rows.length} onChange={e=>setSelected(e.target.checked?null:[])}/></th><th>Пиломатериал / сечение</th><th>Заготовка, м</th><th>Шт.</th><th>Заказ, пог. м</th><th>Заказ, м³</th>{settings.showPrices?<><th>Цена, ₽/м³</th><th>Сумма, ₽</th></>:null}<th>Из чего сформировано</th></tr></thead><tbody>{register.rows.map(r=><tr key={r.id}><td><input type="checkbox" aria-label={`Включить ${r.name} · ${r.finish}`} checked={selected==null||selected.includes(r.id)} onChange={e=>setSelected(old=>{const ids=old??register.rows.map(r=>r.id);return e.target.checked?[...new Set([...ids,r.id])]:ids.filter(id=>id!==r.id);})}/></td><td><b>{r.name}</b><small>{r.finish}</small></td><td>{fmt(r.stockLengthM)}</td><td>{fmt(r.pieces)}</td><td>{fmt(r.orderLengthM)}</td><td>{fmt(r.orderVolumeM3)}</td>{settings.showPrices?<><td>{r.priceM3==null?'Уточнить':money(r.priceM3)}<small>{r.priceSource}</small></td><td>{r.amount==null?'—':money(r.amount)}</td></>:null}<td><details><summary>Источники · {r.sources.length}</summary>{r.sources.map((s,i)=><p key={i}>{s.name} · {s.layer}<br/>{fmt(s.assemblyLengthM)} м × {s.boards} досок = {fmt(s.lengthM)} пог. м
            {onBoard&&report.timberStock.bars.find(b=>b.id===s.id)?.parts.map(p=><button key={p.id} type="button" onClick={()=>onBoard(p.id)}>{s.id} · {p.displayMark||p.id} · {p.length} мм ↗ 3D</button>)}</p>)}</details></td></tr>)}</tbody></table></div>
    {!register.rows.length?<p>В выбранном охвате нет досок с определённым составом и сечением.</p>:null}
    {register.compositions.length?<details className="timber-compositions"><summary>Состав пакетов и изделий · {register.compositions.length}</summary><p>Для изделий шириной 95 мм: две доски толщиной 45 мм; ширина доски соответствует глубине изделия. Например, 95×145 → 2 × 45×145. Состав можно изменить для этого проекта.</p>{register.compositions.map(c=><fieldset key={c.key}><legend>{c.name}</legend><div><Draft label={`Досок в изделии · ${c.name}`} value={c.recipe?.count||0} min={1} integer onCommit={count=>recipe(c.key,{count})}/><Draft label={`Толщина доски, мм · ${c.name}`} value={c.recipe?.thicknessMm||0} min={1} onCommit={thicknessMm=>recipe(c.key,{thicknessMm})}/><Draft label={`Ширина доски, мм · ${c.name}`} value={c.recipe?.widthMm||0} min={1} onCommit={widthMm=>recipe(c.key,{widthMm})}/></div><small>{c.basis}</small></fieldset>)}</details>:null}
    {register.unresolved.length?<details className="timber-unresolved" open><summary>Не включено в заказ · {register.unresolved.length}</summary>{register.unresolved.map((r,i)=><p key={i}>{r.name}: {r.reason}.</p>)}</details>:null}
  </section>;
}
