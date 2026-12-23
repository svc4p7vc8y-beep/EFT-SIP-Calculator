import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,ChevronRight,PanelsTopLeft,DoorOpen,Columns3,House,RectangleHorizontal,Search,X} from 'lucide-react';
import {glazingKind,glazingTitle,windowQuote,windowGeometry,sectionWidths} from '../state/window-products.js';
import {glazingGroups,libraryItems,fittedLibraryItems,libraryCost,libraryGroup,libraryProblem,libraryProduct,leafCaption,sizeOf} from '../state/window-library.js';
import WindowConstruction from '../components/WindowConstruction.jsx';
import './window-library.css';

const icons={window:PanelsTopLeft,door:DoorOpen,block:Columns3,panorama:RectangleHorizontal,shape:House};
export const windowPriceLabel=n=>n==null?'По запросу':n.toLocaleString('ru-RU',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2})+' ₽';
const rub=windowPriceLabel;
const digits=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});
const normalize=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[xх×]/g,' ').replace(/\s+/g,' ').trim();

export function Sketch({p}){
 const w=Number(p.widthMm||p.baseWidthMm),h=Math.max(0,...windowGeometry(p).vertices.map(v=>v[1]));
 if(!(w>0&&h>0))return null;
 const widths=sectionWidths(p),inset=Math.min(w,h)*.08;
 return <svg className="wl-sketch" aria-hidden="true" viewBox={[-inset,-h-inset,w+2*inset,h+2*inset].join(' ')}>
   <g transform="scale(1 -1)">
    <WindowConstruction product={p}/>
    {p.sectionAxis!=='horizontal'&&p.sections.map((leaf,i)=>{
      if(!leaf.openingMode?.startsWith('door_'))return null;
      const left=widths.slice(0,i).reduce((a,b)=>a+b,0),right=left+widths[i],side=leaf.openingMode.endsWith('_left')?1:-1;
      const x=side===1?right-98:left+98;
      return <g key={i} stroke="#975610" strokeLinecap="round" fill="none">
       <path d={'M'+left+' 25H'+right} strokeWidth="48"/>
       <path d={'M'+x+' '+h*.46+'v118h'+(-side*130)} strokeWidth="44"/>
      </g>;
    })}
   </g>
 </svg>;
}

function PriceSource({price,area}){
 const item=price.sample;
 return <div className="wl-source">
  {item&&<><b>Расчёт № {windowQuote(item).quoteId} · образец № {item.number}</b>
   {item.profile&&<span>{item.profile.brand} · {item.profile.system}</span>}
   <span>{item.kind==='door'?'Дверь':'Окно'} {item.widthMm||item.baseWidthMm} × {item.heightMm||Math.max(item.leftHeightMm,item.rightHeightMm)} мм · {digits(item.priceRubExact)} ₽</span>
   {price.estimated&&<span>{digits(item.priceRubExact/item.areaM2Exact)} ₽/м² × {area.toLocaleString('ru-RU',{maximumFractionDigits:4})} м² ≈ {rub(price.unitRub)}</span>}
  </>}
  {!item&&<span>{price.source||price.label}</span>}
  {item&&<span>{price.different?'У образца отличается конструкция или комплектация. ':''}{price.estimated?'Уточните стоимость у изготовителя.':'Историческая цена поставщика. Уточните актуальность.'}</span>}
  {item&&windowQuote(item).quoteId!=='273803'&&!item.accessoriesNote&&<span>Комплектующие со страницы 8 в цену не входят.</span>}
  {item?.accessoriesNote&&<span>{item.accessoriesNote}</span>}
 </div>;
}

function PriceWarning({warning,onPrice,current}){
 const [amount,setAmount]=useState(''),[source,setSource]=useState('');
 const value=Number(amount.replace(',','.'));
 const valid=value>0&&Number.isFinite(value)&&source.trim();
 return <div className="wl-notice" role="status">
   <strong>Цена ориентировочная</strong>
   <div>{warning}</div>
   {onPrice&&<details><summary>Указать свою цену</summary>
     <label>За изделие, ₽<input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
     <label>Источник цены<input value={source} placeholder="Поставщик или расчёт" onChange={e=>setSource(e.target.value)}/></label>
     <button type="button" disabled={!valid} onClick={()=>{
       const at=new Date().toISOString();
       onPrice({geometryPriceReview:false,price:{...current.price,mode:'manual',amountRub:value,source:source.trim(),confirmedAt:at,
         history:[...(current.price?.history||[]),{at,from:current.price?.mode,to:'manual',amountRub:value}]}});
     }}>Применить цену изделия</button>
   </details>}
 </div>;
}

export function LibraryPicker({project,current,onChoose,onPrice,studio=false,detailsOnly=false}){
 const [group,open]=useState(null);
 const opening=current?.openingId?[project.plan,...(project.upperFloors||[])].flatMap(f=>f.openings||[]).find(o=>o.id===current.openingId):null;
 const floor=opening&&Number(opening.sillHeight||0)<=.05;
 const kind=glazingKind(current);
 const cost=current&&libraryCost(project,current);
 return <div className="wl-launch">
  {current&&<>{!detailsOnly&&<div className="wl-current">
    <Sketch p={current}/><div><strong>{glazingTitle(current)}</strong>
    <span>{leafCaption(current)}</span><b>{sizeOf(current)} · {rub(cost.price.unitRub)}</b></div></div>}
    {cost.price.warning&&<PriceWarning key={current.id+cost.price.warning} warning={cost.price.warning} current={current} onPrice={onPrice}/>}
    <details className="wl-price"><summary>{cost.price.sample?'Образец № '+windowQuote(cost.price.sample).quoteId+' · '+cost.price.sample.number:cost.price.label} · расчёт цены</summary>
     <PriceSource {...cost}/>
    </details>
  </>}
  {floor&&<div className="wl-floor">
    <span>{kind==='window'?'У пола выбрано окно. Нужен выход?':'Проём у пола · вид изнутри'}</span>
    <div>{[['window','Окно'],['door','Стеклянная дверь'],['block','Блок']].map(([key,title])=>{
     const Icon=icons[key];
     return <button type="button" key={key} aria-pressed={key===kind} onClick={()=>open(key)}><Icon size={18}/>{title}</button>;
    })}</div>
  </div>}
  {!detailsOnly&&<button type="button" className="wl-open" onClick={()=>open(current?libraryGroup(current):'window')}>
    <PanelsTopLeft size={18}/>{current?'Библиотека окон и дверей':'Добавить из библиотеки'}<ChevronRight size={17}/>
  </button>}
  {group&&createPortal(<LibraryDialog {...{project,current,opening,studio}} initial={group} close={()=>open(null)} choose={p=>{onChoose(p);open(null);}}/>,document.body)}
 </div>;
}

export function LibraryDialog({project,current,opening,studio,initial,close,choose,previousUnit,byArea=false}){
 const dialog=useRef(),grid=useRef();
 const [group,setGroup]=useState(initial),[suppliers,setSuppliers]=useState(false);
 const [search,query]=useState(''),[id,pick]=useState('');
 useLayoutEffect(()=>{const el=dialog.current;el.showModal();return ()=>el.close();},[]);
 const cards=useMemo(()=>(opening?fittedLibraryItems:libraryItems).map(card=>{
    const p=libraryProduct(project,card,current);
    const title=card.title;
    const issue=libraryProblem(p,opening,current)||(opening?.facadeId&&card.base.shape!==current.shape?'Выберите эскиз той же формы, что и пролёт.':'');
    const words=normalize([title,card.ref,leafCaption(card.base),sizeOf(card.base),card.base.profile?.brand,card.base.profile?.system,glazingGroups.find(g=>g[0]===card.group)[1]].join(' '));
    return {...card,title,p,issue,words,...libraryCost(project,p)};
 }),[current,project,opening]);
 const list=cards.filter(c=>!!c.item===suppliers);
 const terms=normalize(search);
 const visible=list.filter(c=>terms?terms.split(' ').every(s=>c.words.includes(s)):c.group===group);
 const selected=visible.find(c=>c.id===id);
 const previous=previousUnit!==undefined?previousUnit:current?libraryCost(project,current).price.unitRub:null;
 const reset=()=>{pick('');query('');grid.current?.scrollTo(0,0);};
 const manual=current&&['manual','parametric'].includes(current.price?.mode);
 return <dialog ref={dialog} className="wl-dialog" aria-label="Библиотека окон и дверей" onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();e.stopPropagation();close();}}>
  <header><div><h2>Окна и стеклянные двери</h2><span>{opening?'Проём '+Math.round(opening.width*1000)+' × '+Math.round(opening.height*1000)+' мм · размеры сохранятся':'Новое изделие без привязки к плану'} · вид изнутри</span></div>
   <button type="button" aria-label="Закрыть библиотеку" onClick={close}><X size={21}/></button>
  </header>
  <div className="wl-controls">
   <div className="wl-tabs">{['Эскизы','Образцы поставщика'].map((name,i)=><button type="button" key={name} aria-pressed={suppliers===!!i} onClick={()=>{setSuppliers(!!i);reset();if(!cards.some(c=>!!c.item===!!i&&c.group===group))setGroup('window');}}>{name}</button>)}</div>
   <label><Search size={16}/><input aria-label="Поиск по библиотеке" type="search" placeholder="Форма, размер, номер расчёта" value={search} onChange={e=>{pick('');query(e.target.value);grid.current?.scrollTo(0,0);}}/></label>
  </div>
  <nav aria-label="Вид изделия">{glazingGroups.map(([key,title])=>{
    const Icon=icons[key],n=list.filter(c=>c.group===key).length;
    return n>0&&<button type="button" key={key} aria-pressed={!terms&&key===group} onClick={()=>{setGroup(key);reset();}}><Icon size={22}/><span>{title}</span></button>;
  })}</nav>
  <div className="wl-body">
   <div className="wl-results" ref={grid}>
    <p>{terms?'Результаты по всем разделам':opening?'Цены за изделие в вашем проёме':'Цена за изделие в размере образца'} · {visible.length}</p>
    <div className="wl-grid">{visible.map(c=><button type="button" key={c.id} aria-pressed={selected===c} onClick={()=>pick(c.id)}>
      {selected===c&&<Check size={18} className="wl-check"/>}
      <Sketch p={c.issue?c.base:c.p}/><b>{c.title}</b>
      {c.item&&<span>{c.ref} · {c.p.profile?.brand}{opening?' · образец '+sizeOf(c.base):''}</span>}
      <span>{c.issue?'Проверьте проём':sizeOf(c.p)}</span><strong>{c.issue?'Подробнее':rub(c.price.unitRub)}</strong>
      {!c.issue&&c.price.warning&&<small className="wl-caution">Ориентир · другое число створок</small>}
    </button>)}</div>
    {!visible.length&&<div><p>Совпадений нет. Измените запрос или выберите раздел.</p><button type="button" onClick={reset}>Сбросить поиск</button></div>}
   </div>
   <aside>
    {!selected?<div className="wl-empty">
     {current&&!byArea?<Sketch p={current}/>:<PanelsTopLeft size={42}/>}
     <b>{byArea?'Сейчас · по площади проёма':current?'Сейчас · '+glazingTitle(current):'Выберите эскиз'}</b>
     {current&&<span>{!byArea&&leafCaption(current)+' · '}{rub(previous)}</span>}
     <p>Выберите карточку, чтобы увидеть расчёт и монтаж до применения.</p>
    </div>:<>
     <div className="wl-breakdown" aria-live="polite">
      <b>{selected.title}</b>
      {selected.issue?<p className="wl-notice">{selected.issue}</p>:<>
       <span>{sizeOf(selected.p)} · {digits(selected.area)} м² · {selected.p.quantity} шт.</span>
       <div><span>Изделие за шт.</span><b>{rub(selected.price.unitRub)}</b></div>
       {previous!=null&&selected.price.unitRub!=null&&<small>Разница за шт. {selected.price.unitRub>previous?'+':''}{rub(selected.price.unitRub-previous)}</small>}
       {selected.p.quantity>1&&selected.price.unitRub!=null&&<div><span>Все изделия</span><b>{rub(selected.price.unitRub*selected.p.quantity)}</b></div>}
       <div><span>Монтаж {selected.manual?'по проекту':'справочно'}</span><b>{rub(selected.labor)}</b></div>
       <div className="wl-total"><span>С монтажом</span><strong>{rub(selected.total)}</strong></div>
       {selected.price.warning&&<p className="wl-notice">{selected.price.warning} Свою цену можно задать после выбора.</p>}
       {manual&&<p className="wl-notice">Тариф проекта сохранится. После замены подтвердите цену.</p>}
       <details><summary>Образец и расчёт цены</summary><PriceSource {...selected}/></details>
       {selected.price.estimated&&!selected.price.warning&&<small>{selected.price.different?'Цена по похожему изделию.':'Цена ориентировочная.'} Дополнительные комплектующие считаются отдельно.</small>}
      </>}
     </div>
     <button type="button" className="wl-confirm" disabled={!!selected.issue} onClick={()=>choose(selected.p)}><Check size={18}/>{studio?'Выбрать в конструкторе':opening?'Заменить в проёме':'Добавить изделие'}</button>
    </>}
   </aside>
  </div>
 </dialog>;
}
