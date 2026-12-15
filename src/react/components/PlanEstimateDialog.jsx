import {useEffect,useId,useMemo,useRef} from 'react';
import {X} from 'lucide-react';
import {PreviewTable} from './ui.jsx';
import ClientProposalButton from './ClientProposalButton.jsx';
import {buildClientEstimate,unpricedClientLines} from '../calculations/client-estimate.js';
import {adjustedEstimateCalculation} from '../calculations/price-adjustments.js';
import {formatMoney} from '../utils/format.js';
import '../styles/plan-estimate-dialog.css';

export default function PlanEstimateDialog({project,calculation,onClose,inline=false}){
 const dialog=useRef(null),title=useId();
 const {estimate,missingPrices}=useMemo(()=>{
   const adjusted=adjustedEstimateCalculation(project,calculation);
   const options=project.settings.print||{};
   return {estimate:buildClientEstimate(adjusted,options),missingPrices:unpricedClientLines(adjusted,options).length>0};
 },[project,calculation]);
 useEffect(()=>{if(inline)return;const previous=document.activeElement,overflow=document.body.style.overflow;dialog.current.showModal();document.body.style.overflow='hidden';return()=>{document.body.style.overflow=overflow;previous?.focus?.();};},[inline]);
 const body=(<div className="plan-estimate-dialog-scroll" tabIndex={0} aria-label="Прокручиваемая смета">
   <ClientProposalButton project={project} calculation={calculation} total={estimate.totals.total} missingPrices={missingPrices}/>
   {estimate.sections.map(section=><section key={section.key}><h3>{section.title}</h3><PreviewTable lines={section.lines}/></section>)}
   {!estimate.sections.length?<p>В выбранном составе нет позиций.</p>:null}
   <footer><span>Материалы: {formatMoney(estimate.totals.materials)} · Работы: {formatMoney(estimate.totals.labor)}</span><strong>Итого: {formatMoney(estimate.totals.total)}</strong></footer>
  </div>);
 if(inline)return body;
 return <dialog ref={dialog} className="plan-estimate-dialog" aria-labelledby={title} onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}}>
  <header><div><h2 id={title}>Смета проекта</h2><small>№ {project.meta.projectNum||'—'} · {project.meta.projectName||project.meta.customer||'Дом'} · текущий состав предложения</small></div><strong>{formatMoney(estimate.totals.total)}</strong><button type="button" aria-label="Закрыть смету и вернуться к плану" onClick={onClose}><X size={22}/></button></header>
  {body}
 </dialog>;
}
