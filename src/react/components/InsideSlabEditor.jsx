import { SlabPurchases } from './SlabPurchases.jsx';
import { Layers } from 'lucide-react';
import { ParameterGroup } from './ParameterBrowser.jsx';
import { NumberField, SelectField, Toggle } from './ui.jsx';
import { formatNumber } from '../utils/format.js';

export default function InsideSlabEditor({project,calculation,write}) {
  const result=calculation.foundation.insideSlab;
  const settings=result.settings;
  const set=(key,value)=>write('settings.insideSlab.'+key,value);
  const lines=calculation.lines.filter(l=>l.id.startsWith('foundation:inside-'));
  const pending=lines.filter(l=>l.pricePending || !(l.price>0));
  const rooms=(project.plan.rooms||[]).filter(r=>r.id&&!r.extension);
  const field=(key,label,suffix='мм',min=0,max=1000,step=10)=>
    <NumberField label={label} value={settings[key]} suffix={suffix} min={min} max={max} step={step} onChange={v=>set(key,v)}/>;
  if(project.services.sipFloor&&!settings.enabled) return <p className="inspector-note">Для внутренней бетонной стяжки отключите SIP-пол в составе расчёта.</p>;
  return <ParameterGroup title="Внутренняя стяжка" icon={Layers} expanded>
    <Toggle label="Бетонный пол внутри стен" checked={settings.enabled} onChange={v=>set('enabled',v)}/>
    {settings.enabled && <>
      {(rooms.length>0 || settings.roomId) && <SelectField label="Зона заливки" value={settings.roomId}
        options={[{value:'',label:'Весь первый этаж'},...rooms.map((room,i)=>({value:room.id,label:room.name||'Комната '+(i+1)}))]}
        onChange={v=>set('roomId',v)}/>}
      {result.errors.map(text=><p key={text} className="assembly-warning" role="alert">{text}</p>)}
      {result.active && <>
        <div className="form-grid">
          {[80,100].map(t=><button type="button" className={'button '+(settings.thicknessMm===t?'primary':'secondary')}
            aria-pressed={settings.thicknessMm===t} key={t} onClick={()=>set('thicknessMm',t)}>{t} мм</button>)}
          {field('thicknessMm','Толщина вручную','мм',1)}
          {field('concreteReservePercent','Запас бетона','%',0,100,1)}
        </div>
        <div className="parameter-readouts">
          {[['Площадь',result.areaM2,'м²'],['Бетон B25',result.concreteNetM3,'м³'],['С запасом',result.concreteOrderM3,'м³'],
            [pending.length?'По известным ценам':'В смете',lines.reduce((sum,l)=>sum+l.qty*l.price,0),'₽']].map(([label,value,unit])=>
            <div className="readout" key={label}><span>{label}</span><strong>{formatNumber(value,unit==='₽'?0:unit==='м²'?2:3)} {unit}</strong></div>)}
        </div>
        <p className="inspector-note">Площадь внутри стен за вычетом перегородок и обвязки. Укладка по объёму без запаса. Цены из прайса фундаментной плиты.</p>
        <details>
          <summary>Подготовка основания и утепление</summary>
          <div className="form-grid">
            {field('sandThicknessMm','Слой песка')}
            {field('stoneThicknessMm','Слой щебня')}
            {settings.sandThicknessMm>0 && field('sandPurchaseFactor','Закупка песка','×',1,3,.01)}
            {settings.stoneThicknessMm>0 && field('stonePurchaseFactor','Закупка щебня','×',1,3,.01)}
            <Toggle label="Геотекстиль" checked={settings.geotextile} onChange={v=>set('geotextile',v)}/>
            {settings.geotextile && field('geotextileReservePercent','Запас текстиля','%',0,100,1)}
            <Toggle label="Плёнка 200 мкм" checked={settings.film} onChange={v=>set('film',v)}/>
            {settings.film && field('filmReservePercent','Запас плёнки','%',0,100,1)}
            <Toggle label="Утеплитель XPS" checked={settings.xpsEnabled} onChange={v=>set('xpsEnabled',v)}/>
            {settings.xpsEnabled && field('xpsThicknessMm','Толщина XPS','мм',10)}
          </div>
        </details>
        <Toggle label="Сварная сетка Ø5 мм · 100×100 мм" checked={settings.meshEnabled} onChange={v=>set('meshEnabled',v)}/>
        {settings.meshEnabled && <>
          <div className="form-grid">
            {field('meshOverlapMm','Нахлёст')}
            {field('meshLayers','Слои','шт',1,2,1)}
          </div>
          {field('meshCardsManual','Карт всего · 0 = авто ('+result.meshAutomatic+')','шт',0,100000,1)}
          <p className="inspector-note">Ориентир для закупки. Из двух направлений выбирается меньшее число карт на каждый участок, без повторного использования обрезков. Укладка сетки отдельно не оценена.</p>
        </>}
        <SlabPurchases settings={settings} set={set} result={result} lines={lines} prefix="foundation:inside-"/>
        {pending.length>0 && <p className="assembly-warning">Укажите в прайсе цены на позиции «{pending.map(l=>l.name).join('», «')}».</p>}
        {project.services.engineeringHeating && <p className="assembly-warning">Проверьте, не учтена ли стяжка этой зоны в тёплом полу.</p>}
        {calculation.foundation.slab?.active && <p className="inspector-note">Заливка поверх фундаментной плиты поднимет пол на {settings.thicknessMm} мм. Проверьте пороги.</p>}
        <p className="inspector-note">Предварительная смета. Основание, толщину и армирование под автомобиль должен проверить конструктор.</p>
      </>}
    </>}
  </ParameterGroup>;
}
