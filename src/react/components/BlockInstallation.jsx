import { foundationBlock, blockRows } from '../calculations/foundation-block.js';
import { formatMoney } from '../utils/format.js';
import { Toggle, NumberField } from './ui.jsx';

export default function BlockInstallation({ project, calculation, onChange, onRowsChange }) {
  const block = foundationBlock(project.settings.piles, calculation.foundation.totalPiles);
  const line = calculation.lines.find(row => row.id === 'foundation:' + block.key);
  const item = project.priceMat.find(row => row.id === block.catalogId);
  const price = line?.price ?? item?.price;
  return <>
    <NumberField label="Блоков в высоту на опору" min={1} max={100} step={1} suffix="шт"
      value={block.rows} onChange={value => onRowsChange(blockRows(value))} />
    <p className="inspector-note" aria-live="polite">{block.layout} · Всего {block.quantity} шт.</p>
    {line && line.qty !== block.quantity && <p role="alert">В смете количество изменено вручную — {line.qty} шт.</p>}
    <Toggle label="Монтаж блоков" checked={block.installed} onChange={onChange}
      hint={block.installed ? 'Блок с установкой' : 'Только поставка блоков'} />
    <p className="inspector-note">
      {price > 0 ? `${formatMoney(price)}/шт.` : 'Укажите стоимость в прайсе.'}
      {line && price > 0 && ` × ${line.qty} шт. = ${formatMoney(line.qty * price)}`}
      {!block.installed && item?.priceEstimated && !line?.projectOverride && ' · Ориентир по ФБС 200×200×400 мм, Лемана ПРО, арт. 84534024.'}
      {' '}Обвязка считается отдельно.
    </p>
  </>;
}
