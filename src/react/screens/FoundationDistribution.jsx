import {useMemo,useState} from 'react';
import {Check,Minus,Plus,RotateCcw,ZoomIn,ZoomOut} from 'lucide-react';
import {boundsOf,houseContourPoints} from '../planner/geometry.js';
import {pointId} from '../planner/foundation-distances.js';
import {distributePiles,distributeRows,distributionRows} from '../planner/foundation-distribution.js';
import './foundation-distribution.css';

const number=(x,d=0)=>x.toLocaleString('ru-RU',{maximumFractionDigits:d});
const mm=x=>number(x*1000,1)+' мм';
const point=(r,i)=>({x:r['x'+i],y:r['y'+i]});
const center=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const isRowSelection=p=>p.type==='pileRow';

function Scheme({base,groups,isRows,selected,onPick,proposal,hint,onClear}){
 const [zoom,setZoom]=useState(1);
 function magnify(event,factor){
   const box=event.currentTarget.closest('.fd-view').querySelector('.fd-scroll');
   const left=(box.scrollLeft+box.clientWidth/2)*factor-box.clientWidth/2;
   const top=(box.scrollTop+box.clientHeight/2)*factor-box.clientHeight/2;
   setZoom(zoom*factor);
   requestAnimationFrame(()=>box.scrollTo(left,top));
 }
 const house=houseContourPoints(base.plan),f=proposal?.foundation||base.foundation;
 const lines=[...f.bindingLines,...f.platformBindingLines].filter(r=>r.include!==false);
 const bounds=boundsOf([...house,...base.foundation.points,...groups.flatMap(g=>[g.a,g.b]),...f.points]);
 const k=Math.min(444/Math.max(.1,bounds.w),340/Math.max(.1,bounds.h));
 const x=p=>38+k*(p.x-bounds.x),y=p=>38+k*(p.y-bounds.y);
 const draw=(a,b,props)=><line x1={x(a)} y1={y(a)} x2={x(b)} y2={y(b)} {...props}/>;
 const run=r=>draw(point(r,1),point(r,2));
 // Hit areas overlap on narrow screens. Resolve a tap by distance to
 // the actual segment/centre, with SVG draw order breaking exact ties.
 function pickNearest(event,key){
   const matrix=event.currentTarget.ownerSVGElement.getScreenCTM();
   if(!matrix||!event.detail)return onPick(key);
   const tap=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
   let best=Infinity,choice=key;
   function consider(id,a,b=a){
     const dx=x(b)-x(a),dy=y(b)-y(a),rx=tap.x-x(a),ry=tap.y-y(a);
     const t=Math.max(0,Math.min(1,(rx*dx+ry*dy)/(dx*dx+dy*dy||1)));
     const d=Math.hypot(rx-t*dx,ry-t*dy);
     if(d<best||(d===best&&id===key)){best=d;choice=id;}
   }
   if(isRows)for(const g of groups)for(const r of g.items)consider(g.key,point(r,1),point(r,2));
   else for(const marker of markers)consider(marker.key,marker.p);
   onPick(choice);
 }
 const action=(key,name)=>({role:'button',tabIndex:0,'aria-label':name,'aria-pressed':selected.includes(key),
    onClick:e=>pickNearest(e,key),onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onPick(key);}}});
 // At intersections give the next parallel choice priority over a crossing line.
 const anchor=groups.find(g=>g.key===selected[0]);
 const parallel=g=>!!anchor&&Math.abs((anchor.b.x-anchor.a.x)*(g.b.y-g.a.y)-(anchor.b.y-anchor.a.y)*(g.b.x-g.a.x))<.0001;
 const priority=g=>parallel(g)?2:g.axis&&!g.axis.startsWith('auto-grid-')?1:0;
 const rows=groups.map((g,i)=>({g,i})).sort((a,b)=>priority(a.g)-priority(b.g));
 const markers=isRows?groups.map(g=>({key:g.key,p:center(g.a,g.b)})):base.foundation.points.map(p=>({key:pointId(p),p}));
 return <div className="fd-view">
   <div className="fd-step"><b>{hint}</b><div className="fd-zoom">
    <button aria-label="Уменьшить схему" disabled={zoom===1} onClick={e=>magnify(e,.5)}><ZoomOut/></button>
    <button aria-label="Увеличить схему" disabled={zoom===4} onClick={e=>magnify(e,2)}><ZoomIn/></button>
    <button aria-label="Сбросить выбор границ" title="Сбросить выбор границ" onClick={onClear}><RotateCcw/></button>
   </div></div>
   <div className="fd-scroll"><svg className="fd-scheme" style={{width:zoom*100+'%',height:zoom*100+'%'}} aria-label="Выбор крайних опор или рядов" viewBox={'0 0 '+(76+bounds.w*k)+' '+(76+bounds.h*k)}>
   <polygon points={house.map(p=>x(p)+','+y(p)).join(' ')} stroke="#8b9e90" fill="#f8fbf5"/>
   <g stroke="#a9bda6" strokeWidth="3">{lines.map((r,i)=><g key={i}>{run(r)}</g>)}</g>
   {isRows&&rows.map(({g,i})=><g key={g.key} {...action(g.key,'Ряд '+(i+1))}>
     <circle cx={x(center(g.a,g.b))} cy={y(center(g.a,g.b))} r={7/zoom} fill="transparent"/>
     {g.items.map(r=><g key={r.id}>
       {draw(point(r,1),point(r,2),{stroke:selected.includes(g.key)?'#0f688e':'#648374',vectorEffect:'non-scaling-stroke',strokeWidth:selected.includes(g.key)?5:2.5,strokeDasharray:proposal&&!selected.includes(g.key)?'4 4':''})}
       {draw(point(r,1),point(r,2),{stroke:'transparent',strokeWidth:18,vectorEffect:'non-scaling-stroke'})}
     </g>)}
   </g>)}
   <g pointerEvents="none">
     {isRows&&proposal&&<g stroke="#368029" strokeWidth="5">{proposal.targets.map((r,i)=><g key={i}>{run(r)}</g>)}</g>}
     {proposal&&[...proposal.checks.ends,...proposal.checks.loose].map((p,i)=><circle key={'warn'+i} cx={x(p)} cy={y(p)} r="7" stroke="#b74528" strokeWidth="1.5" fill="none"/>)}
    {f.points.map(p=><circle key={pointId(p)} cx={x(p)} cy={y(p)} r={4.5/Math.sqrt(zoom)} fill="#173d31" stroke="white"/>)}
     {!isRows&&selected.length===2&&draw(...selected.map(key=>markers.find(m=>m.key===key).p),{stroke:'#186a9b',strokeWidth:2,strokeDasharray:'4 3'})}
     {!isRows&&proposal?.targets.map(p=><circle key={pointId(p)} cx={x(p)} cy={y(p)} r="6" fill="#398722" stroke="#fff"/>)}
   </g>
   {!isRows&&markers.map(({key,p},i)=><g key={key} {...action(key,'Опора '+(i+1))}>
     {!f.points.some(q=>pointId(q)===key)&&<circle cx={x(p)} cy={y(p)} r="5" stroke="#c46835" fill="white" strokeDasharray="2 1"/>}
     <circle cx={x(p)} cy={y(p)} r={12/zoom} fill="transparent"/>
   </g>)}
   {markers.filter(m=>selected.includes(m.key)).map(({key,p})=><g key={key} transform={'translate('+x(p)+' '+y(p)+')'} pointerEvents="none">
    <circle r="11" fill="#086991" stroke="#fff" strokeWidth="2"/>
    <text y="4.5" textAnchor="middle" fontWeight="700" fontSize="13" fill="white">{selected.indexOf(key)+1}</text>
   </g>)}
 </svg></div></div>;
}

export default function FoundationDistribution({base,project,initial,onApply,onBack}){
 const groups=useMemo(()=>distributionRows(base.plan),[base.plan]);
 const [isRows,setRows]=useState(()=>initial?.some(isRowSelection)||false);
 const [selected,setSelected]=useState(()=>[...new Set((initial||[]).map(s=>{
   if(isRowSelection(s))return groups.find(g=>g.items.some(r=>r.id===s.id))?.key;
   if(s.type==='derivedPile')return s.id;
   const p=base.plan.piles.find(p=>p.id===s.id);
   return p&&pointId(p);
 }).filter(key=>key&&(groups.some(g=>g.key===key)||base.foundation.points.some(p=>pointId(p)===key))))]);
 const [count,change]=useState('1');
 const label=isRows?'Рядов между крайними':'Свай между крайними';
 const starting=isRows?'Нажмите на линию первого ряда':'Нажмите на первую сваю';
 const pick=key=>setSelected(prev=>prev.includes(key)?prev.filter(k=>k!==key):prev.length<2?[...prev,key]:[prev[0],key]);
 const next=useMemo(()=>{
   if(selected.length!==2)return {};
   const p={...project,plan:base.plan,settings:{...project.settings,piles:base.settings}};
   try{
     if(count==='')throw Error('Введите количество между границами.');
     const value=Number(count);
     const data=isRows?distributeRows(p,selected[0],selected[1],value):
       distributePiles(p,...selected.map(k=>base.foundation.points.find(q=>pointId(q)===k)),value);
     return {data};
   }catch(e){return {error:e.message};}
 },[selected,base,count,isRows,project]);
 const proposal=next.data;
 const limit=isRows&&groups.find(g=>g.key===selected[0])?.a.y===groups.find(g=>g.key===selected[0])?.b.y?base.settings.autoRowSpacing:base.settings.spacing;
 const switchMode=value=>{if(value!==isRows){setRows(value);setSelected([]);change('1');}};
 return <>
  <nav>
   <button aria-pressed={!isRows} onClick={()=>switchMode(false)}>Между сваями</button>
   <button aria-pressed={isRows} onClick={()=>switchMode(true)}>Между рядами</button>
  </nav>
  <div className="fw-body fd-body">
   <section className="fw-diagram">
    <Scheme {...{base,groups,isRows,selected,proposal}} onPick={pick} onClear={()=>setSelected([])}
      hint={(isRows?groups:base.foundation.points).length<2?(isRows?'Сначала постройте два ряда':'Сначала поставьте две опоры'):selected.length===2?'Крайние остаются на месте':selected.length===0?starting:isRows?'Выберите второй параллельный ряд':'Выберите вторую сваю'}/>
    <small className="fd-key"><span>● Границы</span><span>● Новый шаг</span><span>○ Прежнее положение</span></small>
   </section>
   <section className="fw-options">
    <label htmlFor="fd-num"><b>{label}</b></label>
    <div className="fd-numbers">
     <button aria-label="Уменьшить количество" disabled={Number(count)<=0} onClick={()=>change(String(Number(count)-1))}><Minus/></button>
     <input id="fd-num" type="number" inputMode="numeric" min="0" max="60" step="1" value={count} onFocus={e=>e.target.select()} onChange={e=>change(e.target.value)}/>
     <button aria-label="Увеличить количество" disabled={Number(count)>=60} onClick={()=>change(String(Number(count)+1))}><Plus/></button>
    </div>
    <small>Две крайние {isRows?'линии':'опоры'} в число не входят. Введите 0, чтобы убрать промежуточные {isRows?'ряды':'сваи'}.</small>
    {next.error&&<div className="fw-alert" role="alert">{next.error}</div>}
    {proposal&&<>
     <div className="fd-step-result" aria-live="polite"><small>{mm(proposal.length)} ÷ {Number(count)+1}</small><strong>Шаг {mm(proposal.step)}</strong></div>
     <div className="fd-compare">{[[isRows?'Рядов внутри':'Свай внутри',proposal.previous,count],['Всего опор',base.foundation.totalPiles,proposal.foundation.totalPiles],['Обвязка',number(base.foundation.bindingLength,2)+' м',number(proposal.foundation.bindingLength,2)+' м'],[base.foundation.bindingType==='timber'?'Брус 6 м, шт.':'Доска 6 м, шт.',base.foundation.boardCount,proposal.foundation.boardCount]].map(([title,a,b])=><div key={title}><span>{title}</span><b>{a} → {b}</b></div>)}</div>
     {proposal.step>limit+.0005&&<div className="fw-alert">Шаг превышает заданные {mm(limit)}.</div>}
     {(proposal.checks.loose.length+proposal.checks.ends.length)>0&&<div className="fw-alert">Проверьте красные отметки. Опор вне обвязки {base.checks.loose.length} → {proposal.checks.loose.length}. Концов без опоры {base.checks.ends.length} → {proposal.checks.ends.length}.</div>}
     {base.settings.autoSyncBinding===false&&<small>Автообвязка отключена. Существующие линии сохранены.</small>}
    </>}
    {!selected.length&&<small>{isRows?'Нажимайте на линии между опорами. В автоматической сетке заменяются только её промежуточные ряды.':'Можно выбрать две опоры по горизонтали, вертикали или диагонали. Прежние опоры на этом отрезке будут заменены.'}</small>}
   </section>
  </div>
  <footer><button onClick={onBack}>Назад</button><button className="fw-apply" disabled={!proposal} onClick={()=>onApply({...proposal,plan:{...proposal.plan,showPiles:true}})}><Check/>Применить шаг</button></footer>
 </>;
}
