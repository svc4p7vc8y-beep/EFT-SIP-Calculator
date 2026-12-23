import { Children, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, Files, X } from 'lucide-react';
import PlanProjectSummary from './PlanProjectSummary.jsx';
import '../styles/parameter-browser.css';

const groups = [
  ['', ['scope', 'project']],
  ['Геометрия', ['house', 'partitions', 'openings', 'extensions']],
  ['Конструкции', ['foundation', 'sip', 'roof']],
  ['Инженерия, отделка и доставка', ['engineering', 'internal', 'external', 'delivery']],
  ['Смета и выпуск', ['production', 'print']],
];

function ParameterTile({item, appearance, onChange, onScopeChange, expanded, optionsId, onExpand}) {
  const {id, title, scope, note, resumeCount} = item;
  const {icon: Icon, color} = appearance;
  const checked = scope?.included > 0;
  const resumeHint = !checked && scope?.total > 1
    ? resumeCount < scope.total ? 'Вернуть ' + resumeCount + ' из ' + scope.total : 'Включить все ' + scope.total
    : '';
  const grouped = scope?.total > 1;
  const action = grouped ? 'Выбрать состав' : checked ? 'Исключить из сметы' : resumeHint || 'Включить в смету';
  // Keep Space on the focused button instead of invoking the plan's selection tool.
  return <div className="parameter-tile-wrap" onKeyDown={event => {
    if (event.key === ' ') event.stopPropagation();
  }}>
    <button type="button" className={'parameter-section parameter-tile theme-' + color}
      data-scope-state={scope?.state} title={scopeHint(scope)} onClick={() => onChange(id)}>
      <Icon aria-hidden="true"/><strong>{title}</strong>
      <small>
        {scope?.state === 'partial' && <b className="parameter-partial">{scope.included} из {scope.total}</b>}
        {resumeHint || note}
      </small>
    </button>
    {scope && <button type="button" className="parameter-tile-switch" data-on={checked}
      {...(grouped ? {'aria-expanded':expanded, 'aria-controls':expanded ? optionsId : undefined}
        : {role:'switch', 'aria-checked':checked})}
      aria-label={title + ' в смете'} aria-description={scopeHint(scope)}
      title={action + ' · ' + title} onClick={e => grouped ? onExpand(expanded ? '' : id, e.currentTarget) : onScopeChange(id, !checked)}>
      {grouped && <ChevronDown aria-hidden="true"/>}<span aria-hidden="true"/>
    </button>}
  </div>;
}

function QuickScope({item, optionsId, onScopeChange, close, children}) {
  const panel = useRef(null);
  const {id, title, scope, resumeCount} = item;
  const restore = !scope.included && resumeCount < scope.total;
  useLayoutEffect(() => {
    const node = panel.current;
    node.querySelector('input')?.focus({preventScroll:true});
    const frame = requestAnimationFrame(() => node.scrollIntoView({block:'nearest'}));
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return <section ref={panel} id={optionsId} className="parameter-quick-scope service-groups"
    aria-label={title + ' · состав'} onKeyDown={event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
      if(event.key===' ') event.stopPropagation();
    }}>
    <header>
      <strong>{title}</strong>
      <span aria-live="polite">{scope.included} из {scope.total}</span>
      <button type="button" aria-label="Закрыть выбор состава" onClick={close}><X size={18}/></button>
    </header>
    {children}
    <footer>
      <button type="button" disabled={scope.state==='on'} onClick={()=>onScopeChange(id,true,{all:true})}>Включить все</button>
      {restore
        ? <button type="button" onClick={()=>onScopeChange(id,true)}>Вернуть {resumeCount} из {scope.total}</button>
        : <button type="button" disabled={!scope.included} onClick={()=>onScopeChange(id,false)}>Выключить все</button>}
    </footer>
  </section>;
}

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

export default function ParameterBrowser({ items, project, calculation, estimatePreview, appearance, active, onChange, onScopeChange, renderServices, onPreset, tools, children }) {
  const root = useRef(null);
  const trigger = useRef(null);
  const [expanded, setExpanded] = useState('');
  const optionsId = useId();
  function expand(id, button) {
    trigger.current = button;
    setExpanded(id);
  }
  function closeOptions() {
    setExpanded('');
    trigger.current?.focus();
  }
  const current = Children.toArray(children).find(child => child.props.id === active);
  useLayoutEffect(() => {
    if (active) setExpanded('');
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
            {ids.map(id => <ParameterTile key={id} item={byId.get(id)} appearance={appearance[id]}
              onChange={onChange} onScopeChange={onScopeChange} expanded={id===expanded} optionsId={optionsId} onExpand={expand}/>)}
            {ids.includes(expanded) && <QuickScope item={byId.get(expanded)} optionsId={optionsId}
              onScopeChange={onScopeChange} close={closeOptions}>{renderServices(expanded)}</QuickScope>}
          </div>
          {!title && <button type="button" className="parameter-preset-button" onClick={onPreset}><Files/>Шаблоны параметров</button>}
        </div>)}
      </nav>
    )}
  </div>;
}
