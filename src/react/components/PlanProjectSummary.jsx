import { useProject } from '../state/ProjectContext.jsx';
import { roofControlVisibility } from '../calculations/roof-control-visibility.js';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { buildEstimateParameters } from '../calculations/estimate-parameters.js';
import { unpricedClientLines } from '../calculations/client-estimate.js';
import { formatMoney, formatNumber } from '../utils/format.js';
import EstimateProjectFacts from './EstimateProjectFacts.jsx';

export default function PlanProjectSummary({ project, calculation, preview, items, onChange, appearance }) {
  const { commit }=useProject();
  const roof=project.settings.roof;
  const visibility=roofControlVisibility(roof);
  const enableTrim=key=>commit(next=>{next.settings.roof[key]=true;return next;});
  const { totals } = preview.client;
  const groups = buildEstimateParameters(project, preview.adjusted, undefined, {internal:true});
  const missing = items.filter(item => !item.ready);
  const unpriced = unpricedClientLines(preview.adjusted, project.settings.print || {});
  return <section className="parameter-overview" aria-label="Сводка проекта">
    <header>
      <h3>{project.meta.projectName || 'Проект дома'}</h3>
      <p>{formatNumber(project.plan.house.w, 2)} × {formatNumber(project.plan.house.h, 2)} м · {calculation.metrics.floorCount} эт. · {formatNumber(calculation.metrics.totalFloorArea, 2)} м²</p>
      <dl>
        <div><dt>Материалы</dt><dd>{formatMoney(totals.materials)}</dd></div>
        <div><dt>Работы</dt><dd>{formatMoney(totals.labor)}</dd></div>
        <div className="summary-grand-total"><dt>Итого по смете</dt><dd>{formatMoney(totals.total)}</dd></div>
      </dl>
    </header>
    <details>
      <summary>Габариты, площади и данные проекта<ChevronDown/></summary>
      <EstimateProjectFacts project={project} calculation={calculation} formationDate={new Date().toLocaleDateString('ru-RU')}/>
    </details>
    <h3>Что входит в смету</h3>
    {!groups.length && <p>В смете пока нет позиций.</p>}
    {groups.map(({ key, title, target, rows }) => {
      const { icon: Icon, color } = appearance[target];
      return <section key={key} className={'summary-estimate-group parameter-section theme-' + color}>
        <button type="button" onClick={() => onChange(target)} aria-label={'Изменить параметры · ' + title}>
          <Icon aria-hidden="true"/><strong>{title}</strong><ChevronRight aria-hidden="true"/>
        </button>
      <dl>{rows.map(([label, value], i) => <div key={i}>
          <dt>{label}</dt><dd>{value}</dd>
        </div>)}</dl>
        {key==='roof' && <>
          {visibility.showEaveTrim && roof.includeEaveTrim===false && calculation.roof.mainEaveLength>0 &&
            <button type="button" className="button secondary" onClick={()=>enableTrim('includeEaveTrim')}>+ Включить карнизную планку · {formatNumber(calculation.roof.mainEaveLength,2)} м</button>}
          {visibility.showVergeTrim && roof.includeVergeTrim===false && calculation.roof.mainVergeLength>0 &&
            <button type="button" className="button secondary" onClick={()=>enableTrim('includeVergeTrim')}>+ Включить торцевую планку · {formatNumber(calculation.roof.mainVergeLength,2)} м</button>}
        </>}
      </section>;
    })}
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
