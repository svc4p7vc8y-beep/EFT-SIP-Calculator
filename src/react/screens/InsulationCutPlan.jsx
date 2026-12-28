import './insulation-cut-plan.css';
import React,{useState} from 'react';
import {serializeCsv} from '../utils/csv.js';

const mm=n=>Math.round(n*10)/10;
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:3});
const path=(poly,fn)=>poly.map(ring=>ring.map(([a,b],i)=>(i?'L':'M')+fn(a,b).map(mm).join(' ')).join(' ')+' Z').join(' ');
function local(cut,a,b){
  const left=Math.min(...cut.poly[0].map(p=>p[0]));
  const bottom=Math.min(...cut.poly[0].map(p=>p[1]));
  return cut.turn?[cut.x+cut.h-(b-bottom),cut.y+a-left]:[cut.x+a-left,cut.y+b-bottom];
}

function exportCuts(batches){
  const rows=[['Толщина, мм','Плита','Деталь','Стена','Слой','Ширина, мм','Высота, мм','Контур на плите, мм','Контур на стене, мм']];
  for(const b of batches)for(const sheet of b.sheets)for(const cut of sheet.cuts){
    rows.push([b.stockMm,sheet.number,cut.number,cut.wall,cut.layer,cut.w,cut.h,
      path(cut.poly,(a,y)=>local(cut,a,y)),path(cut.poly,(a,y)=>[a,y])]);
  }
  const url=URL.createObjectURL(new Blob([serializeCsv(rows)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download='Утеплитель-перегородок.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function Board({batch,panels}){
  const [selected,select]=useState(1);
  const sheet=batch.sheets[Math.min(selected,batch.sheets.length)-1];
  if(!sheet)return <p role="alert">Раскладка плит недоступна. Проверьте размеры.</p>;
  const walls=[...new Set(sheet.cuts.map(c=>c.wall))];
  return <details>
    <summary>Плиты {batch.stockMm} мм · {batch.ordered} шт. · {fmt(batch.volume)} м³</summary>
    <p>{batch.height} × {batch.width} мм. В раскрое {batch.sheets.length} шт., целых в запасе {batch.ordered-batch.sheets.length} шт. Общая площадь заполнения {fmt(batch.area)} м².</p>
    <div className="insulation-pager">
      <button type="button" aria-label="Предыдущая плита" disabled={sheet.number===1} onClick={()=>select(sheet.number-1)}>‹</button>
      <label><select aria-label="Плита" value={sheet.number} onChange={e=>select(Number(e.target.value))}>{batch.sheets.map(s=><option key={s.number} value={s.number}>{s.number} · {[...new Set(s.cuts.map(c=>c.wall))].join(', ')}</option>)}</select></label>
      <button type="button" aria-label="Следующая плита" disabled={sheet.number===batch.sheets.length} onClick={()=>select(sheet.number+1)}>›</button>
    </div>
    <div style={{display:'flex',alignItems:'flex-start',gap:12,flexWrap:'wrap'}}>
      <figure style={{margin:0,flex:'1 1 155px',maxWidth:240}}>
        <figcaption>Плита №{sheet.number}</figcaption>
        <svg style={{width:'100%',maxHeight:310}} viewBox={'0 0 '+batch.width+' '+batch.height} role="img" aria-label="Карта раскроя утеплителя">
          <rect width={batch.width} height={batch.height} fill="#eee9e0" stroke="#86988b"/>
          {sheet.cuts.map(c=><path key={c.number} d={path(c.poly,(a,b)=>{const [x,y]=local(c,a,b);return [x,batch.height-y];})}
            fill="#a4d8b5" stroke="#155d40" strokeWidth="1.2" vectorEffect="non-scaling-stroke" fillRule="evenodd"><title>№{c.number} · {c.wall}</title></path>)}
        </svg>
      </figure>
      {walls.map(w=>{
        const p=panels.find(u=>u.id===w);
        if(!p)return null;
        return <figure key={w} style={{margin:0,flex:'1 1 225px',maxWidth:440}}>
          <figcaption>{w} · места установки</figcaption>
          <svg style={{width:'100%',maxHeight:310}} viewBox={'0 0 '+p.width+' '+p.height} role="img" aria-label={'Утеплитель на '+w}>
            <rect width={p.width} height={p.height} fill="#b89064"/>
            {p.openings?.map((o,i)=><rect key={i} x={o.x} y={p.height-o.sill-o.height} width={o.width} height={o.height} fill="white"/>)}
            {p.core[0]?.shape.map((poly,i)=><path key={i} d={path(poly,(x,y)=>[x,p.height-y])} fill="#e6eee4" fillRule="evenodd"/>)}
            {sheet.cuts.filter(c=>c.wall===w).map(c=><path key={c.number} d={path(c.poly,(x,y)=>[x,p.height-y])} fill="#3b985e" stroke="#155d40" strokeWidth="1" vectorEffect="non-scaling-stroke" fillRule="evenodd"/>)}
          </svg>
        </figure>;
      })}
    </div>
    {sheet.cuts.map(c=><div key={c.number}>№{c.number} · {c.wall} · слой {c.layer} · {c.w} × {c.h} мм{c.turn?' · поворот 90°':''}</div>)}
  </details>;
}

export default function InsulationCutPlan({layers}){
  if(!layers?.insulation?.length)return null;
  return <section className="insulation-cuts" aria-label="Раскрой утеплителя">
    <h3>Утеплитель перегородок</h3>
    <p>Зелёным показаны детали выбранной плиты. Размеры даны по габариту детали без припуска, координаты в CSV отсчитываются от левого нижнего угла. Количество уже входит в смету.</p>
    {layers.insulation.map(b=><Board key={b.catalogId} batch={b} panels={layers.panels}/>)}
    <button type="button" onClick={()=>exportCuts(layers.insulation)}>Скачать контуры деталей CSV</button>
  </section>;
}
