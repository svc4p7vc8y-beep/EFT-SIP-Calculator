import {lazy,Suspense,useMemo,useState,useRef,useEffect} from 'react';
import {Box,ChevronLeft,ChevronRight,Maximize2} from 'lucide-react';
import {boardCutIndex,locateBoardCut} from '../calculations/board-cut-navigation.js';
import {productionMark as mark} from '../calculations/production-assembly.js';
import '../styles/timber-board-maps.css';
const ProductionHouse3D=lazy(()=>import('./ProductionHouse3D.jsx'));
const mm=n=>Number(n).toLocaleString('ru-RU')+' мм';
const code=m=>m.id.includes(':')?m.surface:mark(m.id);
const name=m=>m.supportId&&m.surface?m.surface:/обреш[её]тка/i.test(m.material)?m.material:m.name||m.material;
const label=m=>[mark(m),code(m),name(m),mm(m.cutLength)].filter(Boolean).join(' · ');

export default function TimberBoardMaps({project,report,fullReport,selected,onSelect,onLocate,onExpand,onPickBoard}){
  const index=useMemo(()=>boardCutIndex(report),[report]);
  const [query,setQuery]=useState('');
  const active=useRef(null),root=useRef(null);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>root.current?.scrollIntoView({block:'start',behavior:'instant'}));
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const id=selected.length===1&&!fullReport.parts.some(p=>p.id===selected[0])?selected[0]:null;
  const {part,group,related}=locateBoardCut(index,id);
  const position=index.groups.indexOf(group);
  const filter=query.trim().toLocaleLowerCase('ru-RU');
  const matches=useMemo(()=>{
    if(!filter)return [];
    const exact=[],more=[];
    for(const [key,g] of index.rows){
      const p=index.byId.get(key);
      if([key,mark(p),g.key].some(s=>s.toLocaleLowerCase('ru-RU')===filter))exact.push([key,g]);
      else if((g.label+' '+key+' '+label(p)).toLocaleLowerCase('ru-RU').includes(filter))more.push([key,g]);
    }
    return exact.concat(more);
  },[index,filter]);
  const choose=id=>{setQuery('');onSelect(id);};
  const selectGroup=i=>choose(index.groups[i].parts[0].id);
  useEffect(()=>{
    const node=active.current;
    if(node)node.parentElement.scrollTop=Math.max(0,node.offsetTop-node.parentElement.clientHeight/3);
  },[part,group]);
  if(!part&&id)return <div role="status">Эта деталь отсутствует в текущей ведомости. {index.groups.length>0&&<button type="button" onClick={()=>selectGroup(0)}>Открыть первую карту</button>}</div>;
  if(!part)return <p>В выбранном охвате нет карт древесины.</p>;
  const {bar,parts}=group,stock=bar?.stockLengthMm||report.settings.stockLengthMm;
  const layout=fullReport.assembly?.supportLayout;
  const ridgeJoint=layout?.axes.find(j=>j.id===part.id&&j.stud==='ОП-КН-5');
  const ridgeSupport=layout?.parts.some(p=>p.group==='КН'&&p.id===part.id);
  return <section className="timber-board-maps" ref={root} aria-label="Карты хлыстов и расположение в доме">
    <div className="board-cut-column">
      <div className="board-cut-picker">
        <button type="button" aria-label="Предыдущая карта" disabled={!position} onClick={()=>selectGroup(position-1)}><ChevronLeft size={18}/></button>
        <select aria-label="Хлыст или детали без карты" value={position} onChange={e=>selectGroup(Number(e.target.value))}>
          {index.groups.map((g,i)=><option value={i} key={g.key}>{g.label} · {g.parts.length} шт.</option>)}
        </select>
        <button type="button" aria-label="Следующая карта" disabled={position===index.groups.length-1} onClick={()=>selectGroup(position+1)}><ChevronRight size={18}/></button>
      </div>
      <div className="board-cut-search">
        <input type="search" aria-label="Поиск по марке, детали или хлысту" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Марка, номер детали или хлыст"/>
        {filter&&<div>{matches.length?matches.map(([key,g])=><button key={key} type="button" onClick={()=>choose(key)}>{g.label} · {label(index.byId.get(key))}</button>):<p>В этом охвате совпадений нет</p>}</div>}
      </div>
      {bar?<div className="board-cut-blank">
        <strong>{bar.material} · {bar.profile} мм</strong>
        <div className="board-cut-strip" aria-label={'Распил '+bar.id}>
          {bar.parts.map(p=><button type="button" key={p.id} aria-pressed={p.id===part.id}
            title={label(index.byId.get(p.id))} aria-label={label(index.byId.get(p.id))}
            style={{left:p.start/stock*100+'%',width:p.length/stock*100+'%'}} onClick={()=>choose(p.id)}>{mark(p)}</button>)}
        </div>
        <div><span>Хлыст {mm(stock)}</span><span>Остаток {mm(stock-bar.used)}</span></div>
      </div>:<div role="status" className="board-cut-hold"><strong>{group.label}</strong>
        {ridgeJoint||ridgeSupport?<div>
          <b>Конёк Б · разбежка {mm(layout.ridgeStaggerMm)}</b>
          {ridgeJoint?<div>{ridgeJoint.stop} + {mm(ridgeJoint.length-ridgeJoint.stop)} · опора {ridgeJoint.stud}</div>:
            <div>{name(part)} · {mm(part.length)}</div>}
          Распил после согласования рабочих узлов.
        </div>:<div>{group.key==='held'?'Позиция учтена в закупке. Распил пока не разрешён.':'Для детали нет подходящей заготовки. Проверьте длину и опоры для стыка.'}</div>}</div>}
      {related.length>1&&<div className="board-cut-related">Части одной детали {related.map(p=><button key={p.id} aria-pressed={p.id===part.id} onClick={()=>choose(p.id)}>{mark(p)} · {index.rows.get(p.id).bar?.id||'без карты'}</button>)}</div>}
      <div className="board-cut-rows" aria-label="Позиции раскроя">
        {parts.map((p,i)=><button type="button" key={p.id} ref={p.id===part.id?active:null} aria-pressed={p.id===part.id} onClick={()=>choose(p.id)}>
          <b>{mark(p)}</b><span>{name(p)}<small>{bar?'№ '+(i+1)+' · ':''}{code(p)} · {p.profile} мм</small></span>
          <strong>{mm(p.cutLength)}{p.length!==p.cutLength&&<small>Деталь {mm(p.length)}</small>}</strong>
        </button>)}
      </div>
      <button type="button" className="board-cut-locate" onClick={()=>onLocate(part.assemblyMemberId||part.id)}>Показать деталь в конструкции</button>
    </div>
    <div className="board-cut-model">
      <header><Box size={18}/><b>В доме · {mark(part)}</b>
        <button type="button" onClick={()=>onExpand(part.id)}><Maximize2 size={15}/>Открыть 3D</button></header>
      <Suspense fallback={<p>Строю каркас…</p>}>
        <ProductionHouse3D report={fullReport} project={project} boardId={part.id} compactBoard onBoardPick={id=>index.rows.has(id)?choose(id):onPickBoard(id)}/>
      </Suspense>
      <small>Нажмите на доску в модели, чтобы открыть её позицию в раскрое.</small>
    </div>
  </section>;
}
