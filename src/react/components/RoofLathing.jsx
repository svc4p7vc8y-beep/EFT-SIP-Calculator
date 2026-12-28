import React from 'react';
import { NumberField, Toggle } from './ui.jsx';
import { automaticLathStep, roofLathStep } from '../calculations/roof-lathing.js';

export const ROOF_OPTIONS = [
  { value: "profile", label: "Профлист С-21" },
  { value: "profile-st15", label: "Профлист ST15" },
  { value: "metal-tile", label: "Металлочерепица" },
  { value: "soft", label: "Мягкая кровля + OSB" },
  { value: "slate", label: "Шифер волновой" },
];

export default function RoofLathing({ roof, result, onChange }) {
  if (roof.includeCovering === false) return null;
  const roll = roof.shape === 'flat' && roof.flatCoverSystem === 'bitumen';
  const slate = !roll && roof.covering === 'slate';
  const step = roofLathStep(roof);
  const preset = automaticLathStep(roof.covering);
  const stock = result?.slateTotals;
  return <div className="parameter-subgroup" style={{ gridColumn: '1 / -1', minWidth: 0 }}>
    <NumberField label="Шаг обрешётки по осям" value={Math.round(step * 1000)}
      min={100} max={1200} step={10} suffix="мм"
      onChange={mm => {
        // NumericInput also emits the final value on blur. Skip duplicates
        // and unfinished digits so they don't create phantom undo steps.
        if (mm >= 100 && mm <= 1200 && mm !== Math.round(step * 1000))
          onChange('lathStep', mm / 1000);
      }} />
    {!roll && step === preset && <p style={{color:'#336132',margin:'6px 0',fontWeight:600}}>Авто · {Math.round(preset * 1000)} мм</p>}
    {!roll && step !== preset && <button type="button" className="secondary" style={{minHeight:36,marginTop:6}}
      onClick={() => onChange('lathStep', preset)}>
      Вернуть авто · {Math.round(preset * 1000)} мм
    </button>}
    <p className="inspector-note">{roll ? 'Рулонная гидроизоляция по сплошному основанию.' :
      'При смене покрытия шаг подбирается заново. Сверьте его с паспортом покрытия и расчётом нагрузок.'}
      {!roll && roof.covering === 'soft' && ' Сверху сплошной настил ОСБ-3 12 мм.'}
      {!roll && roof.covering === 'metal-tile' && ' Уточните модуль волны и расстояние до второй доски у изготовителя.'}
    </p>
    {slate && <>
      <strong>8 волн · 1750 × 1130 × 5,8 мм</strong>
      <p className="inspector-note">Рабочая ширина 1050 мм. Нахлёст рядов 250 мм. Сплошная обрешётка на первых 700 мм от карниза. ГОСТ Р 71947–2025, пп. 6.5–6.6.</p>
      {stock && <p>На скатах {stock.installed} шт. · к закупке {stock.purchased} шт. Гвозди 4×120 и прокладки по {stock.nails} шт.</p>}
      <Toggle label="Противоветровые скобы" hint="Для сильных порывистых ветров. По 2 шт. на карнизный лист. Цену укажите в смете."
        checked={roof.slateWindClips === true} onChange={v => onChange('slateWindClips', v)} />
      <p className="inspector-note">Сверьте посадку шайб, профиль доборов и несущую способность стропил. Подкладки, коньковая и торцевая доски требуют отдельного подбора. В многоснежных районах проверьте уклон от 30°.</p>
      {result?.slate?.issues.map(text => <p key={text} role="alert">{text}</p>)}
    </>}
  </div>;
}
