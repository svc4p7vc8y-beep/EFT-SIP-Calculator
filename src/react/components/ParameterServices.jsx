import {lazy, Suspense, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Bolt, Cable, ChevronRight, DoorOpen, Droplets, Fan, FileSpreadsheet, Flame, House, Lamp, Layers3, LayoutGrid, Maximize2, Ruler, Settings2, Waves, X} from 'lucide-react';
import {formatMoney} from '../utils/format.js';
import {ChoiceRenderer,Toggle} from './ui.jsx';
import {EngineeringEditor} from './EngineeringEditor.jsx';
import {InternalEditor} from './InternalEditor.jsx';
import {ExteriorEditor} from './ExteriorEditor.jsx';
import '../styles/parameter-services.css';

const Calculators=lazy(()=>import('../screens/Calculators.jsx'));
const SectionResult=lazy(()=>import('../screens/Calculators.jsx').then(m=>({default:m.SectionResult})));
const Nodes=lazy(()=>import('../screens/NodeFastenersScreen.jsx'));
const workspaces={foundation:'piles',sip:'sip',partitions:'sip',roof:'roof',extensions:'terrace',openings:'openings',nodes:'nodes'};
const services=['internal','external','engineering','delivery'];

function ExpandedSection({title,type,calculation,close}){
 const ref=useRef(null);
 useLayoutEffect(()=>{
   const el=ref.current;
   el.showModal();
   return ()=>el.close();
 },[]);
 return createPortal(<dialog className="parameter-expanded" ref={ref} aria-label={title} onKeyDown={e=>e.stopPropagation()}
    onCancel={e=>{e.preventDefault();e.stopPropagation();close();}}>
   <header><strong>{title}</strong><button type="button" aria-label="Вернуться к параметрам" onClick={close}><X size={20}/>К плану</button></header>
   <div className="parameter-expanded-body">
    <ChoiceRenderer.Provider value={null}><Suspense fallback={<p>Загружаем раздел…</p>}>
     {type==='nodes'?<Nodes calculation={calculation}/>:services.includes(type)?
       <SectionResult calculation={calculation} sectionKey={type}/>:<Calculators type={type} onNavigate={close}/>}
    </Suspense></ChoiceRenderer.Provider>
   </div>
 </dialog>,document.fullscreenElement||document.body);
}

export function ParameterTools({active,calculation,title}){
 const [open,setOpen]=useState(false);
 const service=services.includes(active);
 if(!service&&!workspaces[active])return null;
 const lines=calculation.sections.find(s=>s.key===active)?.lines||[];
 const sum=lines.reduce((acc,l)=>acc+l.qty*l.price,0);
 const Icon=service?FileSpreadsheet:Maximize2;
 return <>
  <button type="button" className="parameter-expand" onClick={()=>setOpen(true)}>
   <Icon size={19}/><span>{service?'Ведомость':active==='nodes'?'Открыть расчёт по узлам':'Все настройки и ведомость'}</span>
   {service&&<strong>{formatMoney(sum)}</strong>}<ChevronRight size={16}/>
  </button>
  {open&&<ExpandedSection title={service?'Ведомость · '+title:title} type={workspaces[active]||active} calculation={calculation} close={()=>setOpen(false)}/>}
 </>;
}

const systems=[
 ['engineeringElectric','Электрика',Cable],['engineeringPlumbing','Вода',Droplets],
 ['engineeringSewerage','Канализация',Waves],['engineeringVentilation','Вентиляция',Fan],
 ['engineeringHeating','Отопление',Flame],['common','Общие',Settings2]
];
const internal=[['rooms','Комнаты',LayoutGrid],['doors','Двери и откосы',DoorOpen],['rules','Нормы',Ruler]];
const exterior=[['walls','Стены',House],['layers','Утепление',Layers3],['trims','Доборы',Ruler],
 ['plinth','Цоколь',Bolt],['outdoor','Электрика',Lamp],['rules','Нормы',Settings2]];

function Choices({items,selected,select,status}){
 return <div className="service-choices" role="group" aria-label="Настройки раздела">
  {items.map(([id,label,Icon])=><button type="button" key={id} onClick={()=>select(id)} aria-pressed={id===selected}>
    <Icon size={18}/><span>{label}</span>
    {status&&id!=='common'&&<small data-on={!!status[id]}>{status[id]?'В смете':'Выключено'}</small>}
  </button>)}
 </div>;
}

export function EngineeringOptions({project,calculation,commit,route,volumes}){
 const [selected,select]=useState(()=>systems.find(([id])=>project.services[id])?.[0]||systems[0][0]);
 const detailed=project.settings.engineering?.assemblyVersion===1;
 return <div className="service-pane">
  {detailed?<Choices items={systems} selected={selected} select={select} status={project.services}/>:
    systems.slice(0,-1).map(([id,label])=><Toggle key={id} label={label} checked={project.services[id]} onChange={value=>commit(next=>{next.services[id]=value;return next;})}/>)}
  <EngineeringEditor {...{project,calculation,commit}} focus={selected}/>
  {(!detailed||selected==='engineeringElectric')&&route}
  {volumes}
 </div>;
}

export function FinishOptions({project,calculation,commit,write,kind,volumes,...history}){
 const inside=kind==='internal';
 const service=inside?'internalFinish':'externalFinish';
 const enabled=project.services[service];
 const detailed=inside?project.settings.internal.assemblyVersion===1&&project.settings.internal.mode!=='legacy':project.settings.external.assemblyVersion!==0;
 const [tab,select]=useState(inside?'rooms':'walls');
 const tabs=inside?internal:detailed?exterior:exterior.filter(([key])=>['walls','plinth'].includes(key));
 const focus=tabs.some(([id])=>id===tab)?tab:tabs[0][0];
 return <div className="service-pane">
   <Toggle label={inside?'Внутренняя отделка в смете':'Наружная отделка в смете'} checked={!!enabled} onChange={value=>write('services.'+service,value)}/>
   {enabled?<>{(!inside||detailed)&&<Choices items={tabs} selected={focus} select={select}/>}
    {inside?<InternalEditor {...{project,calculation,commit,focus}}/>:
      <ExteriorEditor {...{project,calculation,commit,focus,...history}}/>}
    {volumes}
   </>:<p className="inspector-note">Включите отделку для настройки. Сохранённые параметры останутся в проекте.</p>}
 </div>;
}
