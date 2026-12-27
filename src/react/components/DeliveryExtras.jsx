import {House, Truck, Trash2} from 'lucide-react';
import {NumberField, Toggle} from './ui.jsx';
import {deliveryItems, deliveryPrice, includesKitAssembly, normalizeDelivery} from '../calculations/delivery-options.js';
import {formatMoney} from '../utils/format.js';
import '../styles/delivery-extras.css';

export default function DeliveryExtras({project,calculation,commit}) {
  const d=normalizeDelivery(project.settings.delivery);
  const assembly=includesKitAssembly(calculation.sections,project.settings.print);
  const lines=calculation.sections.find(s=>s.key==='delivery')?.lines||[];
  const cabin=d.cabinMode==='auto'?assembly:d.cabinMode==='on';
  const sum=rows=>formatMoney(rows.reduce((total,l)=>total+l.price*l.qty,0));
  const change=(key,value,item,field='price')=>commit(next=>{
    next.settings.delivery[key]=value;
    // Only release the exact field the user has just re-entered here.
    if(item){
      const edit=next.estimateOverrides?.find(e=>e.lineId==='delivery:'+item);
      if(edit)delete edit[field];
    }
    return next;
  });
  const rate=(id,label)=>{
    const item=deliveryItems[id],row=lines.find(l=>l.id==='delivery:'+id);
    const price=row?.price??deliveryPrice(project,item);
    const fromCatalog=d[item.key]==null&&!project.estimateOverrides?.some(e=>e.lineId==='delivery:'+id&&e.price!=null);
    return <div className="delivery-rate">
      <NumberField label={label} suffix="₽" step={500} value={price} onChange={v=>change(item.key,v,id)}/>
      {price<=0&&<small className="assembly-warning">Укажите стоимость для сметы.</small>}
      {!fromCatalog&&<button type="button" className="delivery-reset" onClick={()=>change(item.key,null,id)}>Вернуть цену из прайса</button>}
    </div>;
  };
  const wasteQty=lines.find(l=>l.id==='delivery:waste')?.qty??d.wasteCount;
  return <div className="delivery-extras">
    <section>
      <Toggle icon={Truck} label="Общая доставка" checked={d.allIn} onChange={v=>change('allIn',v)}
        hint="Вместо рейсов, километража, разгрузки и вывоза мусора. Бытовка отдельно."/>
      {d.allIn&&rate('total','Общая доставка без бытовки')}
    </section>
      <section>
        <Toggle icon={House} label="Бытовка с доставкой" checked={cabin} onChange={v=>change('cabinMode',v?'on':'off')}
          hint={d.cabinMode==='auto'?(assembly?'Авто · в смете есть сборка домокомплекта':'Авто · сборка домокомплекта не включена'):'Выбрано вручную'}/>
        {d.cabinMode!=='auto'&&<button type="button" className="delivery-reset" onClick={()=>change('cabinMode','auto')}>Включать при сборке автоматически</button>}
        {cabin&&<>{rate('cabin','Аренда за весь срок')}{rate('cabinTrip','Доставка и забор вместе')}
          <div className="delivery-sum"><span>За бытовку</span><b>{sum(lines.filter(l=>l.id==='delivery:cabin'||l.id==='delivery:cabinTrip'))}</b></div>
        </>}
      </section>
      {!d.allIn&&<section>
        <Toggle icon={Trash2} label="Вывоз мусора" checked={d.wasteEnabled} onChange={v=>change('wasteEnabled',v)}/>
        {d.wasteEnabled&&<>
          <NumberField label="Количество вывозов" min={1} step={1} suffix="шт" value={wasteQty}
            onChange={v=>change('wasteCount',Math.max(1,Math.ceil(v)),'waste','qty')}/>
          {rate('waste','Цена одного вывоза')}
        </>}
      </section>}
    <small>Изменения цен здесь действуют только для этого проекта.</small>
    <div className="delivery-sum"><span>Итого по разделу</span><b>{sum(lines)}</b></div>
  </div>;
}
