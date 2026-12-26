import {useState} from 'react';
import {tailBoards,tailFastener} from '../calculations/rafter-extensions.js';
import {calculateProject} from '../calculations/estimate-engine.js';
import {calculateProductionCutting} from '../calculations/production-cutting.js';

export default function TailReview({report,settings,pending,update,project,calculation}){
 const saved=settings.rafterExtensions;
 const [spec,setSpec]=useState(()=>({...saved,approved:false}));
 const [preview,setPreview]=useState(null);
 const [confirmed,setConfirmed]=useState(false);
 const review=report?.rafterExtensions;
 if(!review||(!review.checks.length&&!saved))return null;
 const items=review.checks.filter(x=>!x.reason),blocked=review.checks.filter(x=>x.reason);
 const maximum=k=>Math.max(...items.map(x=>x[k]));
 const range=k=>{
   const round=k==='eave'?Math.round:Math.ceil;
   const a=round(Math.min(...items.map(x=>x[k]))),b=round(maximum(k));
   return (a===b?b:a+'–'+b)+' мм';
 };
 const current=preview?.project===project&&preview.reference===review.reference?preview:null;
 const prices=project.priceMat||[];
 const fasteners=prices.filter(tailFastener);
 const change=(key,value)=>{setSpec(prev=>({...prev,[key]:value}));setConfirmed(false);setPreview(null);};
 const bind=key=>({value:spec[key]??'',onChange:e=>change(key,e.target.value)});
 const field=(key,text)=><label>{text}<input type="number" inputMode="numeric" min="1" {...bind(key)}/></label>;
 function check(){
   try{
     const copy=structuredClone(project);
     const node={...spec,reference:review.reference,approved:true};
     copy.settings.productionCutting.rafterExtensions=node;
     const next=calculateProject(copy);
     if(next.roof.extensionWarning)throw Error(next.roof.extensionWarning);
     const test=calculateProductionCutting(copy,next).rafterExtensions;
     if(!test?.applied)throw Error(test?.error||'Уточните рабочий узел.');
     const delta=next.totals.total-calculation.totals.total;
     if(!Number.isFinite(delta))throw Error('Не удалось сверить стоимость.');
     setPreview({project,node,reference:review.reference,text:'До '+Math.max(...test.pairs.map(t=>t.short.cutLength))+' мм основная заготовка, до '+Math.max(...test.pairs.map(t=>t.part.cutLength))+' мм кобылка. Досок на кобылки по 6 м — '+test.boardCount+', крепёж — '+test.fastenerCount+' шт. Изменение сметы '+(delta>0?'+':'')+delta.toLocaleString('ru-RU',{maximumFractionDigits:2})+' ₽.'});
   }catch(e){setPreview({project,reference:review.reference,text:e.message});}
   setConfirmed(false);
 }
 return <details className="tail-review">
   <summary>Стропила и кобылки · {review.applied?'применено '+items.length:'для проверки '+review.checks.length}</summary>
   {review.error&&<p role="alert">{review.error}</p>}
   {blocked.length>0&&<details><summary>Без решения · {blocked.length}</summary>{blocked.map(b=><p key={b.id}>{b.id} · {b.reason}</p>)}</details>}
   {saved&&<button type="button" className="button secondary" disabled={pending} onClick={()=>update({rafterExtensions:null})}>Вернуть цельные стропила</button>}
   {items.length>0&&<>
     <p>От оси опоры до конька {range('core')}, свес по скату {range('eave')}. Для перекрытия всей ширины опоры выпуск от оси по скату минимум {Math.ceil(maximum('minEnd'))} мм.</p>
     <details><summary>Состав группы · {items.length} шт.</summary>{items.map(q=><p key={q.id}>{q.id} · {q.profile} · {Math.ceil(q.L)} мм · свес {Math.round(q.eave)} мм</p>)}</details>
     <p>Кобылка идёт сбоку вдоль стропила. Её длина равна остатку свеса плюс нахлёст. Сечение, крепление и опирание задаёт конструктор. Пропил и припуски укажите в настройках производства.</p>
     <div className="frame-apply">
       <label>Номер рабочего узла<input type="text" {...bind('ref')}/></label>
       <label>Доска кобылки<select {...bind('board')}><option value="">Выберите сечение</option>{Object.entries(tailBoards).filter(([id])=>prices.some(p=>p.id===id&&p.price>0)).map(([id,name])=><option key={id} value={id}>{name} мм · {id}</option>)}</select></label>
       <label>Сторона от карниза к коньку<select {...bind('side')}><option value="">Выберите сторону</option><option value="left">Слева</option><option value="right">Справа</option></select></label>
       {field('end','Выпуск стропила за ось опоры, мм')}
       {field('lap','Нахлёст вдоль стропила, мм')}
       <label>Крепёж из прайса<select {...bind('fastener')}><option value="">Выберите крепёж</option>{fasteners.map(m=><option value={m.id} key={m.id}>{m.name} · {m.price} ₽/{m.unit}</option>)}</select></label>
       {field('qty','Крепежей на кобылку, шт.')}
       {fasteners.find(m=>m.id===spec.fastener)?.unit==='кг'&&field('grams','Масса одного крепежа, г')}
       <button type="button" className="button secondary" disabled={pending} onClick={check}>Проверить раскрой и смету</button>
       {current&&<p role="status">{current.text}</p>}
       {current?.node&&<><label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Узел согласован конструктором для всей группы</label>
       <button type="button" className="button primary" disabled={pending||!confirmed} onClick={()=>update({rafterExtensions:current.node})}>Применить к группе · {items.length} шт.</button></>}
     </div>
   </>}
 </details>;
}
