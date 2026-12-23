import { Children, useLayoutEffect, useRef } from 'react';
import { ArrowLeft, ChevronDown, Files } from 'lucide-react';
import PlanProjectSummary from './PlanProjectSummary.jsx';
import '../styles/parameter-browser.css';

const groups = [
  ['', ['scope', 'project']],
  ['Геометрия', ['house', 'partitions', 'openings', 'extensions']],
  ['Конструкции', ['foundation', 'sip', 'roof']],
  ['Инженерия, отделка и доставка', ['engineering', 'internal', 'external', 'delivery']],
  ['Смета и выпуск', ['production', 'print']],
];

function scopeHint(scope) {
  if (scope?.state === 'off') return 'Выключено в составе расчёта';
  if (scope?.state === 'partial') return 'Выключено в составе расчёта — ' + scope.excluded.join(', ');
}

export function ParameterGroup({ title, icon: Icon, children, expanded = false }) {
  return <details className="parameter-group" open={expanded}>
    <summary><Icon aria-hidden="true" />{title}<ChevronDown aria-hidden="true" /></summary>
    <div>{children}</div>
  </details>;
}

export default function ParameterBrowser({ items, project, calculation, estimatePreview, appearance, active, onChange, onPreset, tools, children }) {
  const root = useRef(null);
  const current = Children.toArray(children).find(child => child.props.id === active);
  useLayoutEffect(() => {
    const scroller = root.current.closest('.planner-inspector-detail');
    if (scroller) scroller.scrollTop = 0;
  }, [active]);

  const Icon = current && appearance[active].icon;
  const byId = new Map(items.map(item=>[item.id,item]));
  return <div className="parameter-browser" ref={root}>
    {active === 'summary' ? (
      <PlanProjectSummary appearance={appearance} project={project} calculation={calculation} preview={estimatePreview} items={items} onChange={onChange}/>
    ) : current ? <>
      <nav className="parameter-navigation" aria-label="Переключение разделов">
        {groups.flatMap(([,ids])=>ids).map(id=>{
          const {icon: Symbol, color} = appearance[id];
          const {title,scope} = byId.get(id);
          return <button type="button" key={id} title={title} aria-label={title} aria-pressed={active===id}
            data-scope-state={scope?.state} aria-description={scopeHint(scope)}
            className={'parameter-section theme-'+color} onClick={()=>onChange(id)}>
            <Symbol aria-hidden="true"/>
          </button>;
        })}
      </nav>
      <section id={'parameter-' + active} key={active} className={'parameter-section parameter-page theme-' + appearance[active].color}>
        <button type="button" className="parameter-page-title parameter-back" aria-label="Все разделы" onClick={() => onChange('')}>
          <Icon /><strong>{current.props.title}</strong><span><ArrowLeft/> Все разделы</span>
        </button>
        <div className="parameter-section-body">{tools}{current.props.children}</div>
      </section>
    </> : (
      <nav aria-label="Разделы параметров">
        {groups.map(([title, ids]) => <div className="parameter-category" key={title}>
          {title && <h3>{title}</h3>}
          <div>
            {ids.map(id => {
              const item = byId.get(id);
              const {scope} = item;
              const { icon: Symbol, color } = appearance[id];
              return <button type="button" key={id} className={'parameter-section parameter-tile theme-' + color}
                data-scope-state={scope?.state} title={scopeHint(scope)}
                onClick={() => onChange(id)}>
                <Symbol aria-hidden="true" /><strong>{item.title}</strong>
                <small>
                  {scope?.state === 'partial' && <b className="parameter-partial">{scope.included} из {scope.total}</b>}
                  {item.note}
                </small>
              </button>;
            })}
          </div>
          {!title && <button type="button" className="parameter-preset-button" onClick={onPreset}><Files/>Шаблоны параметров</button>}
        </div>)}
      </nav>
    )}
  </div>;
}
