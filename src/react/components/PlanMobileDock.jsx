import {useLayoutEffect, useRef, useState} from 'react';
import {Box, Check, ChevronsDown, GripHorizontal, Maximize2, Scan, SlidersHorizontal, X} from 'lucide-react';
import {EstimateIcon} from './WorkspaceIcons.jsx';
import {navIcons} from './ProjectIcons.jsx';
import '../styles/plan-mobile-dock.css';

const views = [
  ['plan','План',navIcons.plan], ['model','3D',Box],
  ['parameters','Параметры',SlidersHorizontal], ['estimate','Смета',EstimateIcon]
];
const limit = (n, min, max) => Math.max(min, Math.min(n, max));
const money = n => Math.round(n).toLocaleString('ru-RU');

function useDrag(onStart, onMove) {
  const drag = useRef(null);
  return {
    onPointerDown(e) {
      if (drag.current || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {id:e.pointerId,x:e.clientX,y:e.clientY,origin:onStart(e)};
    },
    onPointerMove(e) {
      const d = drag.current;
      if (d?.id === e.pointerId) onMove(d.origin,e.clientX-d.x,e.clientY-d.y);
    },
    onLostPointerCapture(e) {
      if (drag.current?.id === e.pointerId) drag.current=null;
    }
  };
}

export function PlanDivider({pair, setPair, totals}) {
  const [percent,setPercent]=useState(50);
  const divider=useRef(null);
  // Keep pointer movement local so dragging doesn't re-render the plan or the estimate.
  useLayoutEffect(()=>{
    const shell=divider.current.parentElement;
    shell.style.setProperty('--split-at',percent+'%');
    return ()=>shell.style.removeProperty('--split-at');
  },[percent]);
  const [menu,setMenu] = useState(null);
  const move = v => setPercent(limit(Math.round(v), 25, 75));
  const drag = useDrag(e=>{
    setMenu(null);
    const shell=e.currentTarget.parentNode.parentNode;
    const bar=e.currentTarget.getBoundingClientRect();
    const height=shell.clientHeight;
    const center=bar.top+bar.height/2-shell.getBoundingClientRect().top;
    return {percent:center*100/height,height};
  },({percent,height},dx,dy)=>move(percent+dy*100/height));
  const tab = index => {
    const [,label,Icon]=views.find(([id])=>id===pair[index]);
    return <button type="button" aria-expanded={menu===index}
      aria-label={(index?'Нижнее':'Верхнее')+' окно · '+label} onClick={()=>setMenu(menu===index?null:index)}>
      <Icon size={22}/><ChevronsDown size={12}/>
    </button>;
  };
  return <div ref={divider} className="eft-divider">
    {tab(0)}
    <div role="separator" aria-orientation="horizontal" aria-label="Изменить высоту окон" tabIndex={0}
      aria-valuenow={percent} aria-valuemin={25} aria-valuemax={75}
      {...drag} onKeyDown={e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(percent+(e.key==='ArrowUp'?-5:5));}}}
      onDoubleClick={()=>move(50)}>
      {['Материалы','Работы','Итого'].map((label,i)=><span key={label} title={label} aria-label={label+' '+money(totals[i])}>{money(totals[i])}</span>)}
    </div>
    {tab(1)}
    {menu!==null && <>
      <button className="eft-choice-shade" aria-label="Закрыть выбор вида" onClick={()=>setMenu(null)}/>
      <div className="eft-view-list" data-side={menu} role="group" aria-label="Выбор вида" onKeyDown={e=>{if(e.key==='Escape')setMenu(null);}}>
        {views.map(([id,title,Icon])=><button type="button" key={id} aria-pressed={pair[menu]===id} onClick={()=>{
          setPair(pair[1-menu]===id ? [pair[1],pair[0]] : pair.map((v,i)=>i===menu?id:v));
          setMenu(null);
        }}><Icon size={22}/>{title}{pair[menu]===id&&<Check size={16}/>}</button>)}
        <button type="button" onClick={()=>setPair(null)}><Scan size={20}/>Только план</button>
      </div>
    </>}
  </div>;
}

function constrain(box,w,h) {
  const width=limit(box?.width??w*.79,Math.min(230,w),w);
  const height=limit(box?.height??h/3,Math.min(185,h),h);
  return {width,height,left:limit(box?.left??(w-width)/2,0,w-width),top:limit(box?.top??(h-height)/2,0,h-height)};
}

export function PlanMobileModel({slot, close, expand, children}) {
  const ref=useRef(null);
  const [box,setBox]=useState(null);
  const floating=slot==='float';
  useLayoutEffect(()=>{
    if(!floating)return;
    const parent=ref.current.parentElement;
    const fit=()=>setBox(prev=>constrain(prev,parent.clientWidth,parent.clientHeight));
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(parent);
    return ()=>observer.disconnect();
  },[floating]);
  const move=useDrag(()=>box,(start,dx,dy)=>{
    const parent=ref.current.parentElement;
    setBox(constrain({...start,left:start.left+dx,top:start.top+dy},parent.clientWidth,parent.clientHeight));
  });
  const resize=useDrag(()=>box,(start,dx,dy)=>{
    const parent=ref.current.parentElement;
    setBox(constrain({...start,width:start.width+dx,height:start.height+dy},parent.clientWidth-start.left,parent.clientHeight-start.top));
  });
  return <section ref={ref} className="eft-mobile-model" data-pane={slot} aria-label="3D на плане" style={floating?box:undefined}>
    {children}
    {floating&&<>
      <div className="eft-model-grip" {...move} aria-label="Переместить окно 3D"><GripHorizontal size={24}/></div>
      <button type="button" className="eft-model-close" aria-label="Закрыть окно 3D" onClick={close}><X/></button>
      <button type="button" className="eft-model-expand" aria-label="3D и параметры" onClick={expand}><Maximize2 size={21}/></button>
      <div className="eft-model-resize" {...resize} aria-label="Изменить размер окна 3D"><svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" strokeWidth="2"><path d="M5 20 20 5M12 20 20 12M19 20 20 19"/></svg></div>
    </>}
  </section>;
}
