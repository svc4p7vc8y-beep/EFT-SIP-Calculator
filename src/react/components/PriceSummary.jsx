import {useMemo,useState} from 'react';
import {formatMoney,formatNumber} from '../utils/format.js';

// A rate can appear in multiple sections. Never combine different measurement units.
export function useProjectQuantities(calculation,kind){
  return useMemo(()=>{
    const result=new Map();
    for(const section of calculation?.sections||[])for(const line of section.lines){
      if(line.kind!==kind||!line.catalogId||!Number.isFinite(line.qty))continue;
      const key=line.catalogId+'|'+line.unit;
      result.set(key,(result.get(key)||0)+line.qty);
    }
    return result;
  },[calculation,kind]);
}
export function PriceColumns(){
  return <><th className="eft-price-cell">Номенклатура</th><th className="eft-price-cell">Кол-во</th><th className="eft-price-cell">Итого</th></>;
}
export function PriceSummary({row,quantities}){
  const [open,setOpen]=useState(false);
  const qty=quantities.get(row.id+'|'+row.unit);
  return <>
    <td className="eft-price-cell"><button className="eft-line-toggle" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      {row.name} <span className="eft-unit">({row.unit})</span><span className="eft-rate">{Number(row.price).toLocaleString('ru-RU')} ₽ / {row.unit}{row.priceEstimated?' · ориентир':''}</span>
    </button></td>
    <td className="eft-price-cell">{qty==null?'—':formatNumber(qty,qty%1?2:0)}</td>
    <td className="eft-price-cell">{qty==null?'—':formatMoney(row.price*qty)}</td>
  </>;
}
