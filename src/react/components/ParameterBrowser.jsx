import { Children, isValidElement, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ClipboardCheck, ChevronDown, ChevronRight, Home, Search, X } from 'lucide-react';
import '../styles/parameter-browser.css';

const groups = [
  ['Геометрия', ['house', 'partitions', 'openings', 'extensions']],
  ['Конструкции', ['foundation', 'sip', 'roof', 'engineering']],
  ['Смета и выпуск', ['scope', 'delivery', 'production', 'project']],
];

export function ParameterGroup({ title, icon: Icon, children, expanded = false }) {
  return <details className="parameter-group" open={expanded}>
    <summary><Icon aria-hidden="true" />{title}<ChevronDown aria-hidden="true" /></summary>
    <div>{children}</div>
  </details>;
}

function normalize(text) {
  return text.toLowerCase().replaceAll('ё', 'е').replaceAll('сип', 'sip');
}

// Read labels from the same conditional field definitions that produce the form.
// Only the section being edited needs to mount its editors and models.
function collectLabels(children, labels) {
  Children.forEach(children, child => {
    if (!isValidElement(child)) return;
    const { label, title, definitions, children: nested } = child.props;
    if (typeof label === 'string') labels.add(label);
    child.props.searchLabels?.forEach(name => labels.add(name));
    if (typeof child.props['aria-label'] === 'string' && child.type === 'select') labels.add(child.props['aria-label']);
    if (child.type === ParameterGroup) labels.add(title);
    if (Array.isArray(definitions)) definitions.forEach(([, name]) => labels.add(name));
    if (nested) collectLabels(nested, labels);
  });
}

function findMatches(sections, query) {
  const words = normalize(query.trim()).split(/\s+/);
  return sections.flatMap(({ props }) => {
    const labels = new Set([props.title]);
    collectLabels(props.children, labels);
    return [...labels].filter(label => {
      const text = normalize(label === props.title ? label : props.title + ' ' + label);
      return words.every(word => text.includes(word));
    }).map(label => ({ id: props.id, label, title: props.title }));
  });
}

export default function ParameterBrowser({ items, summary, appearance, active, onChange, onPreset, children }) {
  const [query, setQuery] = useState('');
  const pendingField = useRef('');
  const root = useRef(null);
  const sections = Children.toArray(children);
  const current = sections.find(child => child.props.id === active);
  const matches = query.trim() ? findMatches(sections, query) : [];
  const goTo = (id, label = '') => {
    setQuery('');
    pendingField.current = label;
    onChange(id);
  };
  useLayoutEffect(() => {
    const panel = root.current;
    const scroller = panel.closest('.planner-inspector-detail');
    if (scroller) scroller.scrollTop = 0;
    const target = pendingField.current;
    pendingField.current = '';
    if (!target) return;
    const found = [...panel.querySelectorAll('[data-parameter], select[aria-label], .parameter-group > summary')]
      .find(el => (el.dataset.parameter || el.getAttribute('aria-label') || el.textContent) === target);
    if (!found) return;
    for (let parent = found.closest('details'); parent; parent = parent.parentElement.closest('details')) {
      parent.open = true;
    }
    const field = found.querySelector('input:checked, input:not([type="radio"]), select, textarea')
      || found.querySelector('input') || found;
    field.focus({ preventScroll: true });
    found.scrollIntoView({ block: 'center' });
    found.animate?.([{ backgroundColor: '#e2f1c5' }, { backgroundColor: 'transparent' }], 1300);
  }, [active, query]);

  const missing = items.filter(item=>!item.ready);
  const completed = items.length - missing.length;
  const Icon = current && appearance[active].icon;
  return <div className="parameter-browser" ref={root}>
    <div className="parameter-navigation">
      {current && <button type="button" className="parameter-back" aria-label="Все разделы" title="Все разделы" onClick={() => goTo('')}><ArrowLeft /></button>}
      <div className="parameter-search">
        <Search aria-hidden="true" />
        <input type="search" aria-label="Найти параметр" placeholder="Найти параметр…" value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && matches.length) {
              event.preventDefault();
              goTo(matches[0].id, matches[0].label);
            }
            if (event.key === 'Escape') {
              event.stopPropagation();
              setQuery('');
            }
          }} />
        {query && <button type="button" aria-label="Очистить поиск" onClick={() => setQuery('')}><X /></button>}
      </div>
    </div>
    {query.trim() ? <div className="parameter-results">
      {!matches.length && <p role="status">Совпадений нет. Попробуйте часть названия.</p>}
      {matches.map(({id, label, title}) => {
        const Symbol = appearance[id].icon;
        return <button type="button" key={id + label} onClick={() => goTo(id, label)}>
          <Symbol /><span>{label}{title !== label && <small>{title}</small>}</span><ChevronRight />
        </button>;
      })}
    </div> : current ? (
      <section id={'parameter-' + active} key={active} className={'parameter-section parameter-page theme-' + appearance[active].color}>
        <button type="button" className="parameter-page-title" onClick={() => goTo('')}>
          <Icon /><strong>{current.props.title}</strong><span>Все разделы</span>
        </button>
        <div className="parameter-section-body">{current.props.children}</div>
      </section>
    ) : (
      <nav aria-label="Разделы параметров">
        <details className="parameter-overview">
          <summary>
            <ClipboardCheck aria-hidden="true"/>
            <span>Сводка проекта</span>
            <strong>{completed} из {items.length}</strong><ChevronDown aria-hidden="true"/>
          </summary>
          <div className="parameter-overview-body">
            <dl>{summary.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
            <label>Полнота данных · {Math.round(100*completed/items.length)}%
              <progress max={items.length} value={completed}/>
            </label>
            {!!missing.length && <strong>Проверьте разделы</strong>}
            {missing.map(item=><button type="button" key={item.id} onClick={()=>goTo(item.id)}>
              <span>{item.title}<small>{item.note}</small></span><ChevronRight aria-hidden="true"/>
            </button>)}
          </div>
        </details>
        {groups.map(([title, ids]) => <div className="parameter-category" key={title}>
          <h3>{title}</h3>
          <div>
            {ids.map(id => {
              const item = items.find(entry => entry.id === id);
              const { icon: Symbol, color } = appearance[id];
              return <button type="button" key={id} className={'parameter-section parameter-tile theme-' + color}
                onClick={() => goTo(id)}>
                <Symbol aria-hidden="true" /><strong>{item.title}</strong><small>{item.note}</small>
              </button>;
            })}
          </div>
        </div>)}
        <button type="button" className="parameter-preset-button" onClick={onPreset}><Home />Стандарт жилого дома</button>
      </nav>
    )}
  </div>;
}
