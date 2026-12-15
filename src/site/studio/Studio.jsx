import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Check, RotateCcw } from 'lucide-react';
import { albumSummary } from './album.js';
import { labels } from './furnished.js';
import { fmt } from './edit.js';
import { quoteInput } from './model.js';
import { estimatePlans, sizedPlan } from './estimate-plans.js';
import PlanView, { Drawing } from './PlanView.jsx';
import Carousel from './Carousel.jsx';
import './studio.css';

const sections = {
  foundation: 'Сваи и обвязка',
  sip: 'Коробка и стены',
  roof: 'Крыша',
  openings: 'Окна и двери',
};
const money = (n) => (Number.isFinite(n) ? fmt(Math.round(n)) + ' ₽' : 'Уточняется');
const roomTitle = (r) => r.name || { studio: 'Студия', wc: 'Гостевой с/у' }[r.type] || labels[r.type];

function SizeField({ label, value, onChange }) {
  const [draft, setDraft] = useState(null);
  useEffect(() => {
    if (!draft || !/^\d+([.,]\d{1,3})?$/.test(draft)) return;
    const n = Number(draft.replace(',', '.'));
    if (n === value) return;
    const timer = setTimeout(() => onChange(n), 450);
    return () => clearTimeout(timer);
  }, [draft, value, onChange]);
  function commit(e) {
    const text = e.currentTarget.value.trim().replace(',', '.');
    const next = /^\d+(\.\d{0,3})?$/.test(text) ? Number(text) : NaN;
    setDraft(null);
    if (next !== value) onChange(next);
  }
  return (
    <label>
      {label}
      <input
        inputMode="decimal"
        type="text"
        value={draft ?? String(value).replace('.', ',')}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') setDraft(null);
        }}
        onBlur={commit}
      />
    </label>
  );
}
function useQuote(plan, enabled) {
  const worker = useRef(),
    [state, setState] = useState();
  const input = useMemo(() => (enabled ? JSON.stringify(quoteInput(plan)) : null), [plan, enabled]);
  useEffect(() => {
    if (!enabled) return;
    const engine = new Worker(new URL('../house-estimate.worker.js', import.meta.url), { type: 'module' });
    worker.current = engine;
    return () => engine.terminate();
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    const engine = worker.current;
    engine.onmessage = ({ data }) => {
      if (data.id === input) setState({ ...data, input });
    };
    engine.onerror = () => setState({ input, error: 'Расчёт временно недоступен' });
    const timer = setTimeout(
      () => engine.postMessage({ ...JSON.parse(input), id: input, studio: true }),
      100,
    );
    return () => clearTimeout(timer);
  }, [enabled, input]);
  const current = state?.input === input ? state : null,
    r = current?.result;
  const sum = (key) => (!current ? '…' : r?.complete ? 'от ' + money(r[key]) : 'Уточняется');
  return { current, r, sum };
}
function sendLayout(plan, quote, onDiscuss) {
  if (plan.diagram) {
    onDiscuss(
      'Постройка № ' +
        plan.number +
        ' «' +
        plan.title +
        '». Желаемые размеры ' +
        fmt(plan.w, 3) +
        ' × ' +
        fmt(plan.d, 3) +
        ' м. Нужен индивидуальный расчёт.',
      structuredClone(plan),
    );
    return;
  }
  const { sum } = quote;
  onDiscuss(
    'Эскиз № ' +
      plan.number +
      ' «' +
      plan.title +
      '», ' +
      fmt(plan.w, 3) +
      ' × ' +
      fmt(plan.d, 3) +
      ' м, высота стен ' +
      fmt(plan.height, 3) +
      ' м, ' +
      fmt(plan.area) +
      ' м². ' +
      plan.rooms.map((r) => roomTitle(r) + ' ' + fmt(r.w * r.h, 1) + ' м²').join(', ') +
      '. Окон ' +
      plan.windows.length +
      ', дверей ' +
      plan.doors.length +
      '. Комплект ' +
      (sum('kit') === '…' ? 'уточняется' : sum('kit')) +
      ', со сборкой ' +
      (sum('assembled') === '…' ? 'уточняется' : sum('assembled')) +
      '.',
    structuredClone(plan),
  );
}
function Quote({ plan, onDiscuss, quote }) {
  const { current, r, sum } = quote;
  return (
    <div className="st-quote">
      <div className="st-totals" aria-live="polite">
        <div>
          Домокомплект<b>{sum('kit')}</b>
        </div>
        <div>
          Со сборкой<b>{sum('assembled')}</b>
        </div>
      </div>
      {current?.error ? (
        <p role="alert">{current.error}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Раздел</th>
              <th>Комплект</th>
              <th>Со сборкой</th>
            </tr>
          </thead>
          <tbody>
            {r?.sections.map((s) => (
              <tr key={s.key}>
                <th>
                  {sections[s.key]}
                  <small>
                    {s.key === 'foundation'
                      ? r.piles + ' свай'
                      : s.key === 'roof'
                        ? fmt(r.roofArea, 1) + ' м² скатов'
                        : s.key === 'openings'
                          ? plan.windows.length + ' окон · ' + plan.doors.length + ' дверей'
                          : plan.rooms.length + ' помещений'}
                  </small>
                </th>
                <td>{money(s.kit)}</td>
                <td>{money(s.assembled)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>Без террасы, крыльца, мебели, доставки и отделки. Площади по схеме, до вычета стен.</p>
      <button className="st-action" disabled={!current} onClick={() => sendLayout(plan, quote, onDiscuss)}>
        Уточнить стоимость <ChevronRight />
      </button>
    </div>
  );
}

const groups = {
  Все: 'Все',
  Альбом: 'Новые дома 3D',
  'Дома ЭФТ': 'Дома ЭФТ',
  Бани: 'Бани',
  Подборка: 'Новые проекты',
  Новые: 'Идеи',
  Базовые: 'Эскизы',
  Постройки: 'Постройки',
};
export default function Studio({ request, onDiscuss }) {
  const templates = useMemo(estimatePlans, []);
  const details = useRef();
  const [wishes, setWishes] = useState({});
  const [initialView, setInitialView] = useState(1);
  const [chosen, select] = useState(null);
  const [variants, setVariants] = useState({});
  const [filter, setFilter] = useState('Все');
  const [expanded, setExpanded] = useState(false);
  const [message, notify] = useState('');
  const [show, setShow] = useState({ names: true, furniture: true, terrace: true, porch: true });
  const plan = chosen && (variants[chosen.number] || chosen);
  const quote = useQuote(plan, !!plan && !plan.diagram);
  const filtered = templates.filter((t) => filter === 'Все' || t.source === filter);
  function activate(t, view = 1) {
    setInitialView(view);
    select(t);
    setExpanded(false);
    notify('');
  }
  useEffect(() => {
    if (!request) return;
    const target = templates.find((t) => t.id === request.project);
    setFilter(target?.album ? 'Альбом' : 'Все');
    if (target) activate(target, request.view);
    if (target?.album) setExpanded(true);
    const frame = requestAnimationFrame(() =>
      (document.getElementById(target?.album ? 'plan-details' : 'house-estimate') || document.getElementById('house-estimate'))?.scrollIntoView({ block: 'start', behavior: 'instant' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [request, templates]);
  function resize(key, value) {
    const next = { ...plan, [key]: value };
    if (!Number.isFinite(value)) {
      notify('Введите размер в метрах, до трёх знаков после запятой.');
      return;
    }
    try {
      const updated = sizedPlan(chosen, next.w, next.d, next.height);
      setVariants((prev) => ({ ...prev, [plan.number]: updated }));
      notify('');
    } catch (error) {
      notify(
        error.message.startsWith('Допустимый')
          ? error.message
          : 'Этот размер не подходит для выбранной планировки. Попробуйте другой размер.',
      );
    }
  }
  function toggle() {
    setExpanded(!expanded);
    if (!expanded)
      requestAnimationFrame(() =>
        details.current?.scrollIntoView({
          block: 'start',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        }),
      );
  }
  const ready = plan?.diagram || !!quote.current;
  return (
    <div className="st">
      <div className="st-library">
        <div className="st-filters">
          <b>Планировки</b>
          {Object.entries(groups).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={filter === id}
              onClick={() => {
                setFilter(id);
                if (id !== 'Все' && id !== plan?.source) activate(null);
              }}
            >
              {label}
              {id === filter ? ' · ' + filtered.length : ''}
            </button>
          ))}
        </div>
        <Carousel label="Планировки" current={filter + (plan?.number || '')}>
          {filtered.map((t) => {
            const shown = variants[t.number] || t;
            return (
              <button
                type="button"
                key={t.number}
                aria-pressed={chosen === t}
                onClick={() => activate(t)}
                title={t.title}
              >
                <Drawing plan={shown} small />
                <span>
                  <small>
                    № {t.number} · {fmt(shown.area, 1)} м²
                  </small>
                  <strong>{t.title}</strong>
                </span>
                {chosen === t && <Check />}
              </button>
            );
          })}
        </Carousel>
      </div>
      {plan && (
        <>
          <div className="st-summary">
            <div className="st-picked-title">
              <small>{plan.album ? 'Эскиз № ' + plan.number + ' · ' + plan.levelsLabel : plan.diagram ? 'Пример зонирования' : 'Предварительная стоимость'}</small>
              <strong>
                {plan.title} · {fmt(plan.area, 1)} м²
              </strong>
            </div>
            {plan.diagram ? (
              <div className="st-preview-price st-request">
                <small>Индивидуальный расчёт</small>
                <strong>Цена по запросу</strong>
              </div>
            ) : (
              <>
                <div className="st-preview-price" aria-live="polite">
                  <small>Домокомплект</small>
                  <strong>{quote.sum('kit')}</strong>
                </div>
                <div className="st-preview-price" aria-live="polite">
                  <small>Со сборкой</small>
                  <strong>{quote.sum('assembled')}</strong>
                </div>
              </>
            )}
            <button
              type="button"
              className="st-edit"
              aria-expanded={expanded}
              aria-controls="plan-details"
              onClick={toggle}
            >
              {expanded ? 'Свернуть подробности' : 'Подробнее'} <ChevronDown />
            </button>
            <span className="st-scope">
              <button
                type="button"
                className="send-layout"
                disabled={!ready}
                onClick={() => plan.album ? onDiscuss(albumSummary(plan, wishes[plan.id]), plan) : sendLayout(plan, quote, onDiscuss)}
              >
                {plan.album ? 'Запросить расчёт ↗' : plan.diagram ? 'Передать размеры специалисту ↗' : 'Отправить план специалисту ↗'}
              </button>
              {plan.album ? plan.heading : plan.diagram
                ? plan.project.planNote
                : 'По эскизу, без террасы, крыльца, мебели, доставки и отделки.'}
              {!plan.diagram && plan.project && ' Комплектация в каталоге может отличаться.'}
            </span>
          </div>
          {!expanded && quote.current?.error && <p role="alert">{quote.current.error}</p>}
          {expanded && (
            <div
              id="plan-details"
              className="st-details"
              role="region"
              aria-label="План и размеры"
              ref={details}
            >
              <PlanView plan={plan} show={show} setShow={setShow} key={plan.number + '-' + initialView} initialView={initialView} />
              {plan.album ? (
                <aside className="st-side st-album-side">
                  <div><strong>{plan.heading}</strong><p>{plan.desc}</p></div>
                  <div className="st-metrics"><span>{plan.levelsLabel} · {plan.bedrooms}</span><b>≈ {plan.area} м²</b></div>
                  <div className="st-fields"><label>Пожелания по размерам, м
                    <input maxLength={100} placeholder="Например, 12 × 9" value={wishes[plan.id] || ''}
                      onChange={e => setWishes({...wishes, [plan.id]:e.target.value})} />
                  </label></div>
                  <div className="st-quote">
                    <strong>Индивидуальный расчёт</strong>
                    <p>Уточним размеры, проёмы и комплектацию. Подготовим две цены — за домокомплект и за домокомплект со сборкой.</p>
                    <button className="st-action" onClick={() => onDiscuss(albumSummary(plan, wishes[plan.id]), plan)}>Запросить расчёт <ChevronRight /></button>
                  </div>
                </aside>
              ) : <aside className="st-side">
                <div className="st-settings">
                  <div className="st-section">
                    <b>Изменить размеры</b>
                    <button
                      type="button"
                      onClick={() => {
                        setVariants((prev) => ({ ...prev, [plan.number]: chosen }));
                        notify('');
                      }}
                    >
                      <RotateCcw /> Исходные
                    </button>
                  </div>
                  <div className="st-fields">
                    <SizeField label="Длина, м" value={plan.w} onChange={(n) => resize('w', n)} />
                    <SizeField label="Ширина, м" value={plan.d} onChange={(n) => resize('d', n)} />
                    {!plan.diagram && (
                      <SizeField
                        label="Высота стен, м"
                        value={plan.height}
                        onChange={(n) => resize('height', n)}
                      />
                    )}
                  </div>
                  <div className="st-metrics" aria-live="polite">
                    <span>
                      {plan.extension ? 'Основная часть' : 'Габариты'} · {fmt(plan.w, 3)} × {fmt(plan.d, 3)} м
                    </span>
                    <b>{fmt(plan.area, 1)} м²</b>
                  </div>
                  {plan.extension && (
                    <small>
                      Выступ · {fmt(plan.extension[0], 3)} × {fmt(plan.extension[1], 3)} м
                    </small>
                  )}
                  {message && (
                    <p className="st-error" role="alert">
                      {message} Сохранены предыдущие размеры.
                    </p>
                  )}
                </div>
                {plan.diagram ? (
                  <div className="st-quote">
                    <strong>Цена по запросу</strong>
                    <p>{plan.project.planNote}</p>
                    <button className="st-action" onClick={() => sendLayout(plan, quote, onDiscuss)}>
                      Запросить расчёт <ChevronRight />
                    </button>
                  </div>
                ) : (
                  <Quote plan={plan} onDiscuss={onDiscuss} quote={quote} />
                )}
              </aside>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
