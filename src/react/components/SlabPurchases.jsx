import { SelectField } from './ui.jsx';
import { formatNumber } from '../utils/format.js';

export function SlabPurchases({settings,set,result,lines,prefix}) {
  const bags=settings.stonePacking==='bag';
  return <>
    {settings.stoneThicknessMm>0 && <SelectField label="Поставка щебня" value={settings.stonePacking||'bulk'}
      options={[{value:'bulk',label:'Навалом · м³ без доставки'},{value:'bag',label:'Мешок 30 кг · 0,02 м³'}]}
      onChange={v=>set('stonePacking',v)}/>}
    {lines.filter(l=>['stone','xps','mesh'].some(k=>l.id===prefix+k)).map(l=>
      <p className="inspector-note" key={l.id}>
        <strong>{l.id.endsWith('stone')?'Щебень'+(bags?' · '+formatNumber(result.stonePurchaseM3,3)+' м³':''):
          l.id.endsWith('xps')?'XPS · '+result.xpsSheets+' шт. по 0,69 м²':'Сетка · карты 2×3 м'}</strong><br/>
        {formatNumber(l.qty,3)} {l.unit} × {formatNumber(l.price,2)} ₽ = {formatNumber(l.price*l.qty,0)} ₽
      </p>)}
    {settings.xpsEnabled && ![50,100].includes(settings.xpsThicknessMm) &&
      <p className="inspector-note">Цена XPS ориентировочная, пропорционально толщине от цены 100 мм.</p>}
  </>;
}
