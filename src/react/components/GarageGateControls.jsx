import { useState } from 'react';
import { Hand, Zap } from 'lucide-react';
import { NumberField, SelectField } from './ui.jsx';
import { useProject } from '../state/ProjectContext.jsx';
import { gatePriceKey, gateQuote } from '../calculations/garage-gates.js';
import { gateCatalogId, driveTitle, gateSizes, kitUrl } from '../data/garage-gates.js';
import { openingSupplyEnabled } from '../calculations/opening-scope.js';
import './garage-gates.css';

const rub=n=>Number(n)>0 ? Number(n).toLocaleString('ru-RU')+' ₽' : 'Уточнить';

export default function GarageGateControls({opening, change}) {
  const {project}=useProject();
  const [editing,setEditing]=useState(null);
  const key=gatePriceKey(opening);
  const quote=gateQuote(project,opening);
  const oldRate=project.priceMat.find(r=>r.id===gateCatalogId({...opening,garageDrive:null}))?.price;
  const area=Math.round(opening.width*opening.height*1000)/1000;
  const work=Number(project.priceLab.find(r=>r.id==='LAB-110')?.price);
  const included=opening.includeInEstimate!==false && openingSupplyEnabled(project.services,'door');
  const setPrice=value=>{
    const garagePrices={...opening.garagePrices};
    if(value>0) garagePrices[gatePriceKey(opening)]=value;
    else delete garagePrices[gatePriceKey(opening)];
    setEditing(null);
    change({garagePrices});
  };
  return <section className="gate-editor" aria-label="Стоимость гаражных ворот">
    <SelectField label="Исполнение ворот" value={opening.garageDoorType || 'sectional-warm'}
      onChange={garageDoorType=>change({garageDoorType})} options={[
        {value:'sectional-warm',label:'Секционные тёплые RSD02'},
        {value:'roller-shutter',label:'Роллетные'},
      ]}/>
    <strong>Типовой размер, мм</strong>
    <div className="gate-drives">
      {gateSizes.map(([w,h])=><button type="button" className="button secondary" key={w+'x'+h}
        aria-pressed={Math.round(opening.width*1000)===w && Math.round(opening.height*1000)===h}
        onClick={()=>change({width:w/1000,height:h/1000,garageBase:[w,h]})}>{w} × {h}</button>)}
    </div>
    <small>Для другого размера измените ширину и высоту выше. Для нестандартного проёма подберём ближайший размер поставщика и пересчитаем цену по площади.</small>
    <strong>Привод · цена за комплект</strong>
    {!quote && <small>Сохранённая ставка за м² даёт {rub(oldRate*area)}. Выберите привод для пересчёта по размерам.{opening.garageDrive===undefined && ' При изменении размера включится ручной подъём.'}</small>}
    <div className="gate-drives">
      {['manual','electric'].map(drive=>{
        const option=gateQuote(project,{...opening,garageDrive:drive});
        const Icon=drive==='manual'?Hand:Zap;
        return <button type="button" className="button secondary" key={drive}
          aria-pressed={opening.garageDrive===drive} onClick={()=>change({garageDrive:drive,garageBase:opening.garageBase||[Math.round(opening.width*1000),Math.round(opening.height*1000)]})}>
          <Icon size={18}/><span>{driveTitle(drive)}</span>
          <strong>{rub(option?.price)}</strong>
          <small>{option?.manual?'Своя цена':option?.outside?'Уточнить размер':'Ориентир'}</small>
        </button>;
      })}
    </div>
    {quote && <>
      <small><a href={quote.url} target="_blank" rel="noreferrer">{quote.source}</a> · {quote.scaled?'ближайший размер':quote.method.toLowerCase()} · {quote.w}×{quote.h} мм · {rub(quote.reference)}</small>
      {quote.scaled && <small>По площади {quote.area.toLocaleString('ru-RU',{maximumFractionDigits:6})} м² / {(quote.w*quote.h/1e6).toLocaleString('ru-RU')} м² · {rub(quote.panel)}</small>}
      {quote.kit && !quote.manual && <small><a href={kitUrl} target="_blank" rel="noreferrer">SECTIONAL-1000PRO KIT</a> · {rub(quote.motor)} за комплект с рейкой и пультом. Проверьте массу полотна и длину рейки.</small>}
      {quote.warning && <small role="alert">{quote.warning}</small>}
      {quote.manual || editing===key ? <>
        <NumberField label="Своя цена без монтажа" min={1} step={100} suffix="₽" value={quote.manual?quote.price:''} onChange={setPrice}/>
        <button type="button" className="button secondary" onClick={()=>setPrice(0)}>Вернуть ориентир</button>
      </> : <button type="button" className="button secondary" onClick={()=>setEditing(key)}>Задать цену для этого размера</button>}
      {quote.manual && <small>Своя цена за весь комплект действует только для этого размера, исполнения и привода.</small>}
      {included ? <small>Монтаж отдельно · {rub(work)}{work>0 && quote.price>0 && <strong>С монтажом · {rub(quote.price+work)}</strong>}</small>
        : <small>Ворота выключены в составе сметы</small>}
      <button type="button" className="gate-by-area" onClick={()=>change({garageDrive:null})}>По ставке за м² · {rub(oldRate*area)}</button>
    </>}
  </section>;
}
