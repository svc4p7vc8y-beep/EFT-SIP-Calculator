import {useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,Copy,Undo2,Library} from 'lucide-react';
import {lastPlacedWindow} from '../state/repeat-window.js';
import {stampSource,placeSample,insertSample} from '../planner/repeat-opening.js';
import {libraryCost,selectedWindowCost,glazingGroups} from '../state/window-library.js';
import {LibraryDialog,windowPriceLabel as rub} from './WindowLibrary.jsx';
import {openingLineGeometry} from '../planner/opening-drawing.js';

export default function RepeatOpenings({type,project,plan,calculation,commitPlan,initial,done,undo,children}){
 const source=o=>o&&o.type===type&&!o.facadeId?stampSource(o,project.windowProducts.find(w=>w.openingId===o.id)):null;
 const [sample,set]=useState(()=>source(initial)),[library,open]=useState(false),[created,record]=useState([]);
 const [note,tell]=useState(''),[ghost,preview]=useState(null);
 const gesture=useRef(null);
 const last=type==='window'?lastPlacedWindow(project,plan)?.opening:[...plan.openings].reverse().find(o=>o.type===type&&!o.facadeId);
 const copies=plan.openings.filter(o=>created.includes(o.id));
 const estimate=useMemo(()=>sample?.product?libraryCost(project,sample.product):null,[sample,project]);
 const price=sample&&selectedWindowCost(calculation,sample.source.id);
 const totals=copies.map(o=>selectedWindowCost(calculation,o.id));
 const cancel=()=>{gesture.current=null;preview(null)};
 const select=v=>{cancel();set(v);tell('')};
 function candidate(p,tolerance){
   try{return {opening:placeSample(plan,sample,p,project.settings.productionCutting.minPanelWidthMm,Math.max(.35,tolerance))}}
   catch(error){return {error:error.message}}
 }
 const desk={
   down(e,p,tolerance){gesture.current={id:e.pointerId,tolerance};return true},
   track(e,p,tolerance){
     if(!sample||!gesture.current&&e.pointerType==='touch')return false;
     preview(candidate(p,tolerance).opening||null);return true;
   },
   cancel,
   up(e,p){
     const d=gesture.current;if(d?.id!==e.pointerId)return;
     cancel();
     if(!sample){
       const hit=plan.openings.find(o=>o.type===type&&!o.facadeId&&Math.abs(p.x-o.x)<(o.orientation==='v'?d.tolerance:o.width/2+d.tolerance)&&Math.abs(p.y-o.y)<(o.orientation==='v'?o.width/2+d.tolerance:d.tolerance));
       if(hit)select(source(hit));else tell('Коснитесь отдельного проёма. Секции витража редактируются на развёртке.');
       return;
     }
     const {opening,error}=candidate(p,d.tolerance);if(error){tell(error);return}
     commitPlan((next,pr)=>insertSample(pr,next,opening,sample));
     record(a=>[...a,opening.id]);tell('');
   },
   render:(p,u)=><g pointerEvents="none">
    {[...plan.openings.filter(o=>o.id===sample?.source.id),...copies,ghost].filter(Boolean).map(o=>{
      const q=p(o.x,o.y),size=Math.abs(p(o.width,0).x-p(0,0).x);
      return <g key={o.id}><line {...openingLineGeometry(o,q,size)} stroke="#128234" strokeOpacity=".72" strokeWidth={9*u} strokeDasharray={o===ghost?5*u+' '+2*u:undefined}/>
        {o.id===sample?.source.id&&<text x={q.x} y={q.y-11*u} fill="#096133" stroke="#fff" strokeWidth={3*u} paintOrder="stroke" fontWeight="700" fontSize={13*u} textAnchor="middle">Образец</text>}</g>
    })}
   </g>
 };
 return <>
  <div className="unified-bar"><Copy/><strong>Повтор {type==='window'?'окна':'двери'}</strong>
   {sample?<button onClick={()=>select(null)}>Сменить образец</button>:last&&!last.facadeId&&<button onClick={()=>select(source(last))}>Последнее</button>}
   {type==='window'&&<button onClick={()=>open(true)}><Library/>Библиотека</button>}
   <button disabled={!copies.length} onClick={undo}><Undo2/>Отменить</button>
   <button className="u-primary u-end" onClick={done}><Check/>Готово</button>
  </div>
  {children(desk)}
  {sample&&<div className="unified-bar"><b>{Math.round(sample.source.width*1000)} × {Math.round(sample.source.height*1000)} мм</b>
    {type==='window'&&<span>Подоконник {Math.round((sample.source.sillHeight??.9)*1000)} мм</span>}
    {(estimate||price?.included)&&<span>Ориентир · {rub(estimate?.price.unitRub??price.unit)} · монтаж {rub(estimate?.labor??price.installation)}</span>}
    <b>Добавлено {copies.length}{copies.length>0&&totals.every(t=>t.total!=null)?' · '+rub(totals.reduce((s,v)=>s+v.total,0)):''}</b>
  </div>}
  <div className="unified-note" role="status">{note||(sample?'Нажимайте на стены. Копии независимы. Esc завершает серию.':'Выберите образец на плане.')}</div>
  {library&&createPortal(<LibraryDialog project={project} initial={glazingGroups[0][0]} close={()=>open(false)} choose={product=>{select(stampSource(null,product));open(false)}}/>,document.body)}
 </>
}
