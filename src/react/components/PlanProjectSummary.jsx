import { ChevronDown, ChevronRight } from 'lucide-react';
import { buildCommercialScope } from '../calculations/commercial-scope.js';
import { unpricedClientLines } from '../calculations/client-estimate.js';
import { formatMoney } from '../utils/format.js';
import EstimateProjectFacts from './EstimateProjectFacts.jsx';

const quantity = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 });

export default function PlanProjectSummary({ project, calculation, preview, items, onChange }) {
  const { totals, sections } = preview.client;
  const descriptions = new Map(buildCommercialScope(project, preview.adjusted, project.settings.print || {}, preview.client)
    .map(item => [item.key,item]));
  const missing = items.filter(item => !item.ready);
  const unpriced = unpricedClientLines(preview.adjusted, project.settings.print || {});
  return <section className="parameter-overview" aria-label="Сводка проекта">
    <header>
      <h3>{project.meta.projectName || 'Проект дома'}</h3>
      <dl>
        <div><dt>Материалы</dt><dd>{formatMoney(totals.materials)}</dd></div>
        <div><dt>Работы</dt><dd>{formatMoney(totals.labor)}</dd></div>
        <div className="summary-grand-total"><dt>Итого по смете</dt><dd>{formatMoney(totals.total)}</dd></div>
      </dl>
    </header>
    <details open>
      <summary>Параметры дома в смете<ChevronDown/></summary>
      <EstimateProjectFacts project={project} calculation={calculation} formationDate={new Date().toLocaleDateString('ru-RU')}/>
    </details>
    <h3>Что входит в смету</h3>
    <p>С учётом выбранных слоёв, настроек печати и изменений цен. Откройте раздел для просмотра позиций.</p>
    {!sections.length && <p>В смете пока нет позиций.</p>}
    {sections.map(section => <details key={section.key} className="summary-estimate-group">
      <summary><span>{section.title}</span><strong>{formatMoney(section.amount)}</strong><ChevronDown/></summary>
      {descriptions.get(section.key)?.summary && <p>{descriptions.get(section.key).summary}</p>}
      {descriptions.get(section.key)?.blocks?.map((block,i)=><p key={i}>
        <strong>{block.title}</strong> {block.paragraphs?.join(' ') || block.text}
      </p>)}
      {section.lines.map((line,i)=><div className="summary-estimate-line" key={i}>
        <span>{line.name}</span>
        <small>{line.kind==='labor'?'Работа':'Материал'} · {quantity.format(line.qty)} {line.unit} × {formatMoney(line.price)}</small>
        <strong>{formatMoney(line.qty*line.price)}</strong>
      </div>)}
    </details>)}
    <button type="button" onClick={()=>onChange('scope')}>Изменить состав расчёта<ChevronRight/></button>
    {!!unpriced.length && <details className="summary-unpriced">
      <summary>Без цены · {unpriced.length}<ChevronDown/></summary>
      {unpriced.map((line,i)=><p key={i}>{line.name}</p>)}
    </details>}
    <h3>Проверка данных · {items.length-missing.length} из {items.length}</h3>
    {missing.map(item=><button type="button" key={item.id} onClick={()=>onChange(item.id)}>
      <span>{item.title}<small>{item.note}</small></span><ChevronRight/>
    </button>)}
  </section>;
}
