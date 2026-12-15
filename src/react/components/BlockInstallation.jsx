import { foundationBlock } from '../calculations/foundation-block.js';
import { formatMoney } from '../utils/format.js';
import { Toggle } from './ui.jsx';

export default function BlockInstallation({ project, calculation, onChange }) {
  const block = foundationBlock(project.settings.piles);
  const line = calculation.lines.find(row => row.id === 'foundation:' + block.key);
  const item = project.priceMat.find(row => row.id === block.catalogId);
  const price = line?.price ?? item?.price;
  return <>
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
