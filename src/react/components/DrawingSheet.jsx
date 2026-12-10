import {useLayoutEffect,useRef} from 'react';
import {fitDrawingSheet} from '../export/sheet-layout.js';
import '../styles/drawing-sheet.css';
export default function DrawingSheet({project,title,id,total,children,meta,revision='',status='Предварительный комплект',paper='A3',preview=false,date,projectNumber}){
 const ref=useRef(null),wrap=useRef(null);
 useLayoutEffect(()=>{
  const sheet=ref.current;if(!sheet)return;
  let frame=0,lastWidth=-1;
  const fit=()=>{
   frame=0;fitDrawingSheet(sheet);
   if(preview&&wrap.current){
    const scale=Math.min(1,wrap.current.clientWidth/sheet.offsetWidth);
    const transform=`scale(${scale})`,height=`${sheet.offsetHeight*scale}px`;
    if(sheet.style.transform!==transform)sheet.style.transform=transform;
    if(wrap.current.style.height!==height)wrap.current.style.height=height;
   }
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(fit);};
  fit();
  const observer=new ResizeObserver(entries=>{
   // Preview height is our output, not an input: observing it caused a feedback loop.
   const width=preview?wrap.current?.clientWidth:sheet.clientWidth;
   if(width!==lastWidth||entries.some(e=>e.target===sheet.querySelector('.sheet-content-inner'))){lastWidth=width;schedule();}
  });
  observer.observe(preview?wrap.current:sheet);
  const content=sheet.querySelector('.sheet-content-inner');if(content)observer.observe(content);
  sheet.addEventListener('load',schedule,true);
  return()=>{observer.disconnect();cancelAnimationFrame(frame);sheet.removeEventListener('load',schedule,true);};
 },[children,preview,paper]);
 const name=project?.meta?.projectName||'Домокомплект SIP',number=projectNumber||project?.meta?.projectNum||'ЭФТ',author=project?.meta?.author||'—';
 const sheet=<section ref={ref} className={`mounting-sheet eft-drawing-sheet paper-${paper}`} data-sheet-id={id} aria-label={`Лист ${id}: ${title}`}><header>{title}</header>{meta?<div className="release-sheet-meta">{meta}</div>:null}<div className="mounting-content"><div className="sheet-content-inner">{children}</div></div><footer className="drawing-sheet-footer"><div className="sheet-note">{status}<br/>Размеры в мм. {revision?`Ревизия ${revision}`:''}</div><div className="drawing-titleblock"><div className="sheet-signatures"><span>Разработал</span><span>{author}</span><span>Проверил</span><span>—</span><span>Дата</span><span>{date?new Date(date).toLocaleDateString('ru-RU'):new Date().toLocaleDateString('ru-RU')}</span></div><div className="sheet-project-code">{number} · КД</div><div className="sheet-project-name">{name}</div><div className="sheet-discipline">Конструктивные решения</div><div className="sheet-stage">Стадия<br/><b>{status==='В производство / монтаж'?'Р':'Э'}</b></div><div className="sheet-number">Лист<br/><b>{id}</b></div><div className="sheet-count">Листов<br/><b>{total}</b></div><div className="sheet-view-title">{title}</div><div className="sheet-brand">ЭФТ</div></div></footer></section>;
 return preview?<div className="drawing-sheet-preview" ref={wrap}>{sheet}</div>:sheet;
}
