import { useEffect, useId, useState } from 'react';
import { asset } from '../data.js';

const sizes = {
  b: [1.65,2.02], i:[1.02,2.02], s:[2.46,.92], l:[2.46,.92], a:[.88,.88],
  k:[3,.61], c:[1.65,.61], v:[1.65,.61], tv:[1.65,.35], h:[1.65,.61],
  t:[1.65,.82], z:[.88,.88], j:[1.54,.72], u:[.4,.65], m:[.66,.48],
  o:[.61,.61], n:[1.71,1.1], f:[2.01,1.1], st:[.93,2.65], step:[1.42,.75],
  car:[1.82,4.57], p:[.52,.52], r:[1.23,1.23],
};
const names = {b:'Спальня',i:'Спальня',s:'Гостиная',l:'Гостиная',k:'Кухня',n:'Сауна',st:'Лестница',f:'Бильярд'};
function Furniture({item}) {
  const [type,x,y,q,W,D] = item;
  const [baseW,baseD] = sizes[type] || [.6,.6];
  const w=W||baseW, d=D||baseD;
  const box=(a,b,u,v,r=.055)=><rect x={a} y={b} width={u} height={v} rx={r}/>;
  return <g transform={`translate(${x} ${y}) rotate(${90*q})`}>
    {['p','r'].includes(type) ? <circle r={w/2}/> : box(-w/2,-d/2,w,d)}
    {['b','i'].includes(type) && <>
      {box(-w*.43,-d*.46,w*.86,.39)}
      {box(-w*.49,-d*.18,w*.98,d*.65)}
    </>}
    {['l','s','a'].includes(type) && box(-w*.42,-.4,w*.84,.58)}
    {type==='l' && box(w/2-.8,-1.3,.8,.88)}
    {type==='t' && [-1,1].map(s=><g key={s}>
      {box(-w*.4,s*(d/2+.23)-.2,.4,.4)}
      {box(w*.4-.4,s*(d/2+.23)-.2,.4,.4)}
    </g>)}
    {type==='k' && <>{box(-w*.35,-.19,.48,.38)}{box(w*.25-.24,-.2,.48,.4)}</>}
    {['u','z','o','m','j'].includes(type) && box(-w*.38,-d*.37,w*.76,d*.74,.12)}
    {['st','step','n'].includes(type) && Array.from({length:type==='st'?11:3},(_,i)=>
      <path key={i} d={`M${-w/2} ${d*((i+1)/(type==='st'?12:4)-.5)}h${w}`}/>)}
  </g>;
}

function Wall({edge, compact}) {
  const {x,z,A,length,gaps,outer}=edge;
  const w = compact ? (outer ? .125 : .075) : (outer ? .2 : .11);
  return <g transform={`translate(${x} ${z}) rotate(${A*180/Math.PI})`}>
    <path d={`M0 0H${length}`} stroke={compact ? "#d4ddc7" : "#e0e8d8"} strokeWidth={w} strokeLinecap="square"/>
    {gaps.map(([a,b,c],i)=><g key={i}>
      <rect x={a} width={b-a} y={-w*.56} height={w*1.12} fill="#425849"/>
      {['p','w','r'].includes(c) && <path d={`M${a} 0H${b}`} stroke={compact ? "#83cbd0" : "#95dbe8"} strokeWidth={compact ? ".105" : ".07"}/>}
      {['d','e'].includes(c) && <path d={`M${a} 0v${b-a} A${b-a} ${b-a} 0 0 0 ${b} 0`} fill="none" stroke="#c0d3b5" strokeWidth=".035"/>}
    </g>)}
  </g>;
}

export default function AlbumDrawing({plan, floor, show, compact = false}) {
  const deckPattern = useId();
  const [data,setData] = useState(null);
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(asset('studio/album/'+plan.number+(floor?'b':'')+'.json'),{signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error(); return r.json();})
      .then(setData).catch(()=>{if(!controller.signal.aborted) setFailed(true)});
    return ()=>controller.abort();
  },[plan.number,floor]);
  if(!data) return <span role="status">{failed?'Схема недоступна. Откройте рендер планировки.':'Загружаем схему…'}</span>;
  return <AlbumSheet data={data} plan={plan} floor={floor} compact={compact} show={show} deckPattern={deckPattern}/>;
}
export function AlbumSheet({data, plan, floor, compact = false, show, deckPattern}) {
  const {main,decks,tile,edges,f}=data;
  const points=[...main,...decks].flat();
  const xs=points.map(v=>v[0]),ys=points.map(v=>v[1]);
  const x=Math.min(...xs),y=Math.min(...ys);
  const pad = compact ? .15 : .88;
  const polygons=(group,fill,stroke="#869d89")=>group.map((points,i)=>
    <polygon key={i} points={points.join(' ')} fill={fill} stroke={stroke} strokeWidth=".032"/>);
  return <span className="st-sheet">
    <svg viewBox={[x-pad,y-pad,Math.max(...xs)-x+2*pad,Math.max(...ys)-y+2*pad].join(' ')}
      role="img" aria-label={plan.title+' · схема этажа '+(floor+1)}>
      {compact && decks.length > 0 && <defs>
        <pattern id={deckPattern} patternUnits="userSpaceOnUse" width=".16" height=".16">
          <rect width=".16" height=".16" fill="#5e513c"/>
          <path d="M0 .08H.16" stroke="#95815c" strokeWidth=".016"/>
        </pattern>
      </defs>}
      {show.terrace && (compact ? polygons(decks, 'url(#' + deckPattern + ')', '#c3a87d') : polygons(decks,'#796550'))}
      {polygons(main,compact ? '#3a5045' : '#405649')}
      {polygons(tile,compact ? '#344e51' : '#3b5960')}
      {show.furniture && <g stroke={compact ? "#d1dac8" : "#bdcaba"} strokeWidth={compact ? ".03" : ".035"} fill={compact ? "#647368" : "#65776b"}>
        {f.filter(([,u,v])=>show.terrace||main.some(poly=>poly.reduce((odd,[a,b],i)=>{
          const [c,d]=poly[(i+1)%poly.length];
          return (b>v)!==(d>v)&&u<(c-a)*(v-b)/(d-b)+a?!odd:odd;
        },false))).map((item,i)=><Furniture key={i} item={item}/>)}
      </g>}
      {edges.map((edge,i)=><Wall key={i} edge={edge} compact={compact}/>)}
      {show.names && <g fontSize=".28" textAnchor="middle" fill="white" fontWeight="600"
        stroke="#203b30" strokeWidth=".083" paintOrder="stroke">
        {f.map(([kind,x,y],i)=>names[kind]&&<text key={i} x={x} y={y+.09}>{names[kind]}</text>)}
      </g>}
    </svg>
  </span>;
}
