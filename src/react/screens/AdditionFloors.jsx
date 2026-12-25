import React from 'react';
import {HousePlus} from 'lucide-react';
import {NumberField} from '../components/ui.jsx';
import {additionLevel,coldAdditions} from '../calculations/addition-floors.js';
import {hasHorizontalCeiling} from '../../calculations/floor-height.js';
import {formatNumber} from '../utils/format.js';
import './addition-floors.css';

function Choice({label,options,value,onChange}){
  return <div className="addition-options" role="group" aria-label={label}>
    {options.map(([key,text])=><button key={key} type="button" aria-pressed={key===value}
      onClick={()=>{if(key!==value)onChange(key);}}>{text}</button>)}
  </div>;
}

export default function AdditionFloors({project,calculation,onChange}){
  const zones=coldAdditions(project.plan);
  const {services}=project;
  const ceilingHere=calculation.metrics.floorCount===1&&hasHorizontalCeiling(project.plan);
  return zones.map(zone=>{
    const {deckZ}=additionLevel(project,zone);
    const joists=zone.floorMode==='joists',bare=zone.deckBoard==='none';
    const level=bare?'Верх лаг':'Настил';
    const amount=calculation.lines.filter(l=>l.source==='addition-floor'&&l.id.startsWith('sip:'+zone.id+'-'))
      .reduce((n,l)=>n+Number(l.qty)*Number(l.price),0);
    return <section className="addition-floors" aria-label={zone.name} key={zone.id}>
      <div className="addition-title"><HousePlus size={18}/><strong>{zone.name}</strong><b>{formatNumber(zone.area,2)} м²</b></div>
      <div className="addition-caption">Пол пристройки</div>
      <Choice label="Пол пристройки" options={[[ 'sip','СИП' ],['joists',bare?'Только лаги':'Лаги и настил'],['none','Без пола']]}
        value={zone.floorMode} onChange={floorMode=>onChange(zone,{floorMode})}/>
      {zone.floorMode==='sip'&&!services.sipFloor&&<p>СИП-пол выключен в составе расчёта.</p>}
      {joists&&<>
        <div className="addition-caption">Доска настила</div>
        <Choice label="Доска настила" options={[['28x145','28×145 мм'],['45x145','45×145 мм'],['none','Без настила']]}
          value={zone.deckBoard} onChange={deckBoard=>onChange(zone,{deckBoard})}/>
        <NumberField label="Шаг лаг 50×150 мм, до" min={200} max={1200} step={50} suffix="мм" value={zone.joistSpacingMm}
          onChange={joistSpacingMm=>onChange(zone,{joistSpacingMm})}/>
        <div className="addition-total"><span>{bare?'Каркас с монтажом':'Пол с монтажом'}</span><b>{formatNumber(amount,2)} ₽</b></div>
        <p>{services.sipFloor?(deckZ===0?level+' вровень с полом дома.':level+' на '+Math.abs(deckZ)+' мм '+(deckZ<0?'ниже':'выше')+' СИП-пола дома.'):(bare?'Верх лаг':'Верх настила')+' на '+deckZ+' мм выше обвязки.'} Расценки террасы. Пролёты и опирание требуют проверки.</p>
      </>}
      <div className="addition-caption">СИП-потолок пристройки</div>
      {ceilingHere?<Choice label="СИП-потолок пристройки" options={[['sip','Как в доме'],['none','Без потолка']]}
        value={zone.ceilingMode} onChange={ceilingMode=>onChange(zone,{ceilingMode})}/>:<p>На этом этаже отдельный СИП-потолок не предусмотрен.</p>}
      {ceilingHere&&zone.ceilingMode==='sip'&&!services.sipCeiling&&<p>СИП-потолок выключен в составе расчёта.</p>}
    </section>;
  });
}
