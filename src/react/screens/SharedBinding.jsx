import {useMemo,useState} from 'react';
import {calculateProject} from '../calculations/estimate-engine.js';

const format=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const coord=l=>[l.x1,l.y1,l.x2,l.y2].map(n=>Math.round(n*1000));
function movedLines(before,after){
  return before.platformBindingLines.flatMap(l=>{
    const current=after.platformBindingLines.find(x=>x.id===l.id);
    const from=coord(l),to=current&&coord(current);
    if(to&&from.every((n,i)=>n===to[i]))return [];
    return [from.join(' · ')+' → '+(to?to.join(' · '):'общая сторона')];
  });
}
export default function SharedBinding({project,calculation,commit}){
  const [open,setOpen]=useState(false);
  const piles=project.settings.piles;
  const enabled=!!(piles.alignSharedPlatforms&&piles.unifySharedBinding);
  const flags=useMemo(()=>({alignSharedPlatforms:!enabled,unifySharedBinding:!enabled}),[enabled]);
  const preview=useMemo(()=>open?calculateProject({...project,settings:{...project.settings,piles:{...project.settings.piles,...flags}}}):null,[open,project,flags]);
  if(piles.layoutReference!=='floorEdges'||piles.includePlatforms===false||
    !project.plan.platforms?.some(p=>p.include!==false&&p.binding?.mode==='shared'&&p.foundation?.mode==='shared'))return null;
  const old=calculation.foundation,next=preview?.foundation;
  const delta=preview&&preview.totals.total-calculation.totals.total;
  return <div style={{gridColumn:'1 / -1',minWidth:0}}>
    <button className="button secondary" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{enabled?'Отключить совмещение террас':'Совместить опоры террас'}</button>
    {next&&<div className="inspector-note">
      <p>{enabled?'Вернуть автоматические опоры и обвязку к краям террас.':'Перенести автоматические опоры и обвязку общих площадок на ближайшие оси дома. Общую сторону учесть один раз.'} Проверьте ручные линии отдельно.</p>
      <div>Опоры {old.totalPiles} → {next.totalPiles} шт.</div>
      <div>Обвязка по осям {format(old.bindingLength)} → {format(next.bindingLength)} м</div>
      <div>Закупка {old.boardCount} → {next.boardCount} шт.</div>
      <strong>Смета {format(calculation.totals.total)} → {format(preview.totals.total)} ₽ ({delta>0?'+':''}{format(delta)} ₽)</strong>
      <details><summary>Оси до и после · X₁ Y₁ X₂ Y₂, мм</summary>
        {movedLines(old,next).map((text,i)=><p key={i}>{text}</p>)}
      </details>
      <button type="button" className="button primary" onClick={()=>{commit(next=>{Object.assign(next.settings.piles,flags);return next;});setOpen(false);}}>Применить в проекте</button>
      <button type="button" className="button secondary" onClick={()=>setOpen(false)}>Отмена</button>
    </div>}
  </div>;
}
