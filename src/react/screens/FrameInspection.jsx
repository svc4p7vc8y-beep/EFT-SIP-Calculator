import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronLeft,ChevronRight,Focus,X} from 'lucide-react';
import PlateChoices from './PlateChoices.jsx';
import {inspectFrame} from '../calculations/frame-inspection.js';
import {frameViewer} from './frame-viewer.js';
import './frame-inspection.css';

const groups={roof:'Балки',posts:'Стойки',binding:'Обвязка',stock:'Доски'};
const status={gap:'Проверить',review:'Нужен узел',axis:'Оси совпали'};

export default function FrameInspection({source,report,scene,close}){
  const dialog=useRef(),host=useRef(),viewer=useRef(),active=useRef();
  const [error,setError]=useState(false),[selected,setSelected]=useState(''),[context,setContext]=useState(true);
  const [filter,setFilter]=useState(''),[onlyProblems,setOnlyProblems]=useState(false);
  const rows=useMemo(()=>inspectFrame(report,scene),[report,scene]);
  const group=filter||rows[0]?.group;
  const items=rows.filter(r=>r.group===group&&(!onlyProblems||r.level==='gap'));
  const current=items.find(r=>r.id===selected)||items[0];
  const [variant,setVariant]=useState(null);
  const choice=current&&variant?.row===current?variant.index:0;
  const view=current?.variants?.[choice]||current;
  const index=items.indexOf(current);
  const step=n=>setSelected(items[(index+n+items.length)%items.length].id);
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  useEffect(()=>{
    if(!source.current)return;
    try{viewer.current=frameViewer(host.current,source.current);setError(false);}
    catch{setError(true);}
    return ()=>{viewer.current?.dispose();viewer.current=null;};
  },[scene,source]);
  useEffect(()=>{if(current)viewer.current?.show(view===current?current:{...current,...view},context);},[current,context,scene,view]);
  useEffect(()=>{active.current?.scrollIntoView({block:'nearest'});},[current]);
  return createPortal(<dialog className="eft-check-frame" aria-label="Проверка каркаса" ref={dialog}
    onCancel={e=>{e.preventDefault();close();}} onKeyDown={e=>e.stopPropagation()}>
    <section>
      <header><div><strong>Узлы каркаса</strong><small>Проверка геометрии без расчёта прочности</small></div>
        <button type="button" onClick={close} aria-label="Закрыть проверку"><X size={21}/></button></header>
      <nav aria-label="Группы узлов">{Object.entries(groups).map(([k,name])=>{
        const count=rows.filter(v=>v.group===k).length;
        return <button type="button" key={k} disabled={!count} aria-pressed={group===k} onClick={()=>{setFilter(k);setSelected('');setOnlyProblems(false);}}>{name} <b>{count}</b></button>;
      })}</nav>
      <main>
        <div className="frame-inspect-view">
          <div className="frame-inspect-stage" ref={host} hidden={!current||error} aria-label="Выбранный узел в 3D"/>
          {error?<p>Нет доступа к WebGL. Результаты проверки доступны в списке.</p>:!current?<p>Нет узлов для выбранного фильтра.</p>:null}
          <footer>
            <label><input type="checkbox" checked={context} onChange={e=>setContext(e.target.checked)}/> Соседние элементы</label>
            <button type="button" onClick={()=>viewer.current?.fit()} aria-label="Вписать узел"><Focus size={17}/></button>
          </footer>
        </div>
        <aside>
          <div className="frame-step">
            <button type="button" aria-label="Предыдущий узел" disabled={items.length<2} onClick={()=>step(-1)}><ChevronLeft size={20}/></button>
            <span>{index+1} из {items.length}</span>
            <button type="button" aria-label="Следующий узел" disabled={items.length<2} onClick={()=>step(1)}><ChevronRight size={20}/></button>
            <label><input type="checkbox" checked={onlyProblems} onChange={e=>setOnlyProblems(e.target.checked)}/> Только проблемы</label>
          </div>
          {current&&<article key={current.id} data-level={current.level} aria-live="polite">
            <b>{current.title}</b><small>{status[current.level]}</small>
            <PlateChoices options={current.options} value={choice} onChange={index=>setVariant({row:current,index})}/>
            {view.details.map((text,i)=><p key={i}>{text}</p>)}
          </article>}
          <div className="frame-list" aria-label="Выбор узла">
            {items.map(row=><button type="button" ref={current===row?active:null} key={row.id} aria-pressed={current===row} onClick={()=>setSelected(row.id)} data-level={row.level}>
              <span>{row.title}</span><small>{status[row.level]}</small></button>)}
          </div>
        </aside>
      </main>
    </section>
  </dialog>,document.body);
}
