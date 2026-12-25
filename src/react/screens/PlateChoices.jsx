import React from 'react';

export default function PlateChoices({options,value,onChange}){
  if(!(options?.length>1))return null;
  return <label className="plate-axis-choice">Вариант стыка
    <select value={value} onChange={event=>onChange(Number(event.target.value))}>
      {options.map((o,i)=><option value={i} key={o.stops.join('-')}>
        {i===0?'Подбор · ':''}{o.lengths.join(' + ')} мм
      </option>)}
    </select>
  </label>;
}
