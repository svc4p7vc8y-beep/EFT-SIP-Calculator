import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer2,
  Hand,
  DoorOpen,
  PanelsTopLeft,
  Ruler,
  Trash2,
  Undo2,
  Redo2,
  ChevronDown,
  SplitSquareHorizontal,
  Armchair,
  ArrowLeftRight,
  RotateCw,
  ChevronRight,
  Plus,
  Check,
  RotateCcw,
} from 'lucide-react';
import { asset } from '../data.js';
import { library, startPlan } from './library.js';
import { labels } from './furnished.js';
import {
  initialise,
  validate,
  items,
  fmt,
  resizeHouse,
  makeDecks,
  segments,
  addFurniture,
  movePiece,
  mount,
  location,
  deckAt,
  shift,
  changeGeometry,
} from './edit.js';
import { quoteInput, resizeRoom } from './model.js';
import Board, { removeObject, Thumbnail } from './Board.jsx';
import Carousel from './Carousel.jsx';
import './studio.css';

const tools = [
  [
    'select',
    MousePointer2,
    'Выбрать',
    'Перетащите стену, проём или мебель. Перенесите комнату на другую для обмена.',
  ],
  ['pan', Hand, 'Обзор', 'Перетащите чертёж. Два пальца меняют масштаб.'],
  ['windows', PanelsTopLeft, 'Окно', 'Нажмите на наружную стену для установки окна.'],
  ['doors', DoorOpen, 'Дверь', 'Нажмите на наружную стену или перегородку.'],
  [
    'split',
    SplitSquareHorizontal,
    'Стена',
    'Проведите вдоль новой перегородки внутри комнаты. Дверь добавится сразу.',
  ],
  ['furniture', Armchair, 'Мебель', 'Выберите предмет для выбранной комнаты.'],
  ['measure', Ruler, 'Рулетка', 'Укажите две точки или протяните линию между ними.'],
  ['remove', Trash2, 'Удалить', 'Нажмите на объект. Удаление общей стены объединит две прямоугольные комнаты.'],
];
const sections = { foundation: 'Сваи и обвязка', sip: 'Коробка и стены', roof: 'Крыша', openings: 'Окна и двери' };
const money = (n) => (Number.isFinite(n) ? fmt(Math.round(n)) + ' ₽' : 'Уточняется');
const roomTitle = (r) => r.name || { studio: 'Студия', wc: 'Гостевой с/у' }[r.type] || labels[r.type];
function NumberField({ label, value, onChange, step = 0.1 }) {
  return (
    <label>
      {label}
      <input
        key={value}
        type="number"
        inputMode="decimal"
        step={step}
        defaultValue={Number(value.toFixed(3))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = e.target.valueAsNumber;
          e.target.value = Number(value.toFixed(3));
          if (Number.isFinite(n) && n !== value) onChange(n);
        }}
      />
    </label>
  );
}
function useQuote(plan, enabled) {
  const worker = useRef(),
    [state, setState] = useState();
  const input = JSON.stringify(quoteInput(plan));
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
    const timer = setTimeout(() => engine.postMessage({ ...JSON.parse(input), id: input, studio: true }), 100);
    return () => clearTimeout(timer);
  }, [enabled, input]);
  const current = state?.input === input ? state : null,
    r = current?.result;
  const sum = (key) => (!current ? '…' : r?.complete ? 'от ' + money(r[key]) : 'Уточняется');
  return { current, r, sum };
}
function sendLayout(plan, quote, onDiscuss) {
  const { sum } = quote;
  onDiscuss(
    'Эскиз № ' +
      plan.number +
      ' «' +
      plan.title +
      '», ' +
      fmt(plan.w) +
      ' × ' +
      fmt(plan.d) +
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
const groups = ['Все', 'Дома ЭФТ', 'Бани'];
const initialSelection = (p) => ({ kind: 'room', id: p.rooms[0].id });
function session(plan) {
  return { plan, back: [], forward: [] };
}
export default function Studio({ request, onDiscuss }) {
  const editor = useRef(),
    cache = useRef(new Map());
  const templates = useMemo(() => library.filter((t) => t.project).map((t) => initialise(startPlan(t))), []);
  const [state, setState] = useState(() => session(templates[0]));
  const { plan, back, forward } = state;
  const [selection, select] = useState(() => initialSelection(plan));
  const [tool, setTool] = useState('select'),
    [message, notify] = useState('');
  const [show, setShow] = useState({ furniture: true, names: true, decks: true });
  const [filter, setFilter] = useState('Дома ЭФТ'),
    [tab, setTab] = useState('rooms');
  const [chosen, setChosen] = useState(false);
  const [editing, setEditing] = useState(false);
  const quote = useQuote(plan, chosen);
  function toggleEditor() {
    setEditing(!editing);
    if (!editing) {
      setTab('rooms');
      requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    }
  }
  const filtered = templates.filter((t) => filter === 'Все' || t.source === filter);
  const room = plan.rooms.find((r) => r.id === selection.id) || plan.rooms[0];
  const { kind, i } = selection;
  const opening = ['windows', 'doors'].includes(kind) ? plan[kind][i] : null;
  const deck = kind === 'deck' ? plan.decks[i] : null;
  const wall = kind === 'wall' ? segments(plan)[i] : null;
  const piece = kind === 'piece' ? room.fixtures[i] : null;
  useEffect(() => {
    if (!request) return;
    const target = templates.find((t) => t.project?.id === request.project);
    if (target) {
      setFilter(target.source);
      activate(target);
    }
    const frame = requestAnimationFrame(() =>
      document.getElementById('house-estimate')?.scrollIntoView({ block: 'start', behavior: 'instant' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [request]);
  function filterPlans(group) {
    setFilter(group);
    if (group !== 'Все' && group !== plan.source) {
      setChosen(false);
      setEditing(false);
    }
  }
  function chooseTool(name) {
    setTool(name);
    notify('');
    if (name === 'furniture') setTab('rooms');
  }
  function choose(target) {
    select(target);
    chooseTool('select');
    setTab('rooms');
  }
  function change(edit) {
    const next = structuredClone(plan);
    try {
      const selected = edit(next);
      validate(next);
      setState({ plan: next, back: [...back.slice(-29), plan], forward: [] });
      choose(selected || selection);
    } catch (err) {
      notify(err.message);
    }
  }
  function history(undo) {
    const list = undo ? back : forward;
    if (!list.length) return;
    const next = list.at(-1);
    setState({
      plan: next,
      back: undo ? back.slice(0, -1) : [...back, plan],
      forward: undo ? [...forward, plan] : forward.slice(0, -1),
    });
    choose(initialSelection(next));
  }
  function activate(t) {
    cache.current.set(plan.number, state);
    const next = cache.current.get(t.number) || session(t);
    setState(next);
    select(initialSelection(next.plan));
    chooseTool('select');
    setChosen(true);
    setEditing(false);
  }
  function toggleDeck(type) {
    change((p) => {
      const found = p.decks.findIndex((d) => d.kind === type);
      if (found >= 0) p.decks.splice(found, 1);
      else {
        const d = makeDecks(p).find((d) => d.kind === type);
        if (!d) throw Error('Сначала добавьте входную дверь.');
        p.decks.push(d);
      }
      return initialSelection(p);
    });
  }
  function sizeDeck(n, axis) {
    change((p) => {
      if (n < 0.6 || n > 10) throw Error('Размер настила от 0,6 до 10 м.');
      const d = p.decks[i],
        vert = ['left', 'right'].includes(d.side);
      const at = {
        x: d.x + (d.side === 'left' ? d.w : vert ? 0 : d.w / 2),
        y: d.y + (d.side === 'top' ? d.h : vert ? d.h / 2 : 0),
      };
      d[axis] = n;
      p.decks[i] = deckAt(p, d.kind, at, vert ? d.h : d.w, vert ? d.w : d.h);
    });
  }
  function objectControls() {
    if (opening)
      return (
        <div className="st-controls">
          <b>{kind === 'doors' ? (opening.entrance ? 'Входная дверь' : 'Дверь') : 'Окно'}</b>
          {kind === 'windows' ? (
            <span>1200 × 1200 мм</span>
          ) : (
            <>
              <NumberField
                label="Ширина, м"
                value={opening.w}
                onChange={(w) =>
                  change((p) => mount(p, kind, i, location(opening.edge, opening.start + opening.w / 2), w))
                }
              />
              <NumberField
                label="Высота, м"
                value={(opening.height ?? (kind === 'doors' ? 2050 : 1200)) / 1000}
                onChange={(h) =>
                  change((p) => {
                    p[kind][i].height = Math.round(h * 1000);
                  })
                }
              />
            </>
          )}
          {kind === 'windows' && (
            <NumberField
              label="От пола, м"
              value={(opening.sill ?? 850) / 1000}
              onChange={(h) =>
                change((p) => {
                  p.windows[i].sill = Math.round(h * 1000);
                })
              }
            />
          )}
          {kind === 'doors' && (
            <button
              onClick={() =>
                change((p) => {
                  p.doors[i].reverse = !p.doors[i].reverse;
                })
              }
            >
              Петли
            </button>
          )}
        </div>
      );
    if (deck)
      return (
        <div className="st-controls">
          <b>{deck.kind === 'porch' ? 'Крыльцо' : 'Терраса'}</b>
          <NumberField label="Длина, м" value={deck.w} onChange={(n) => sizeDeck(n, 'w')} />
          <NumberField label="Ширина, м" value={deck.h} onChange={(n) => sizeDeck(n, 'h')} />
          <small>Вне сметы</small>
        </div>
      );
    if (piece)
      return (
        <div className="st-controls">
          <b>{items[piece.kind][0]}</b>
          <span>
            {fmt(piece.w)} × {fmt(piece.h)} м
          </span>
          <button
            onClick={() =>
              change((p) => movePiece(p, room.id, i, { x: piece.x + piece.w / 2, y: piece.y + piece.h / 2 }, true))
            }
          >
            <RotateCw /> Повернуть
          </button>
        </div>
      );
    if (wall)
      return (
        <div className="st-controls">
          <b>Перегородка · {fmt(wall.b - wall.a)} м</b>
          <button onClick={() => change((p) => shift(p, wall, wall.fixed - 0.1))}>−10 см</button>
          <button onClick={() => change((p) => shift(p, wall, wall.fixed + 0.1))}>+10 см</button>
        </div>
      );
    if (kind === 'measure')
      return (
        <b>
          Замер ·{' '}
          {fmt(
            Math.hypot(plan.measures[i].a.x - plan.measures[i].b.x, plan.measures[i].a.y - plan.measures[i].b.y),
            3,
          )}{' '}
          м
        </b>
      );
    return (
      <div className="st-controls">
        <input
          aria-label="Название комнаты"
          key={room.id + roomTitle(room)}
          defaultValue={roomTitle(room)}
          maxLength={26}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== roomTitle(room))
              change((p) => {
                p.rooms.find((r) => r.id === room.id).name = name;
              });
          }}
        />
        <NumberField
          label="Длина, м"
          value={room.w}
          onChange={(v) => change((p) => changeGeometry(p, () => resizeRoom(p, room.id, 'x', v - room.w)))}
        />
        <NumberField
          label="Ширина, м"
          value={room.h}
          onChange={(v) => change((p) => changeGeometry(p, () => resizeRoom(p, room.id, 'y', v - room.h)))}
        />
        <button onClick={() => chooseTool('swap')} title="Обменять комнаты" aria-label="Обменять комнаты">
          <ArrowLeftRight />
        </button>
      </div>
    );
  }
  return (
    <div className="st">
      <div className="st-library">
        <div className="st-filters">
          <b>
            Планировки <small>{filtered.length}</small>
          </b>
          {groups.map((group) => (
            <button key={group} aria-pressed={filter === group} onClick={() => filterPlans(group)}>
              {group}
            </button>
          ))}
        </div>
        <Carousel label="Планировки" current={filter + (chosen ? plan.number : '')}>
          {filtered.map((t) => {
            const current = t.number === plan.number,
              shown = current ? plan : cache.current.get(t.number)?.plan || t;
            return (
              <button key={t.number} aria-pressed={chosen && current} onClick={() => activate(t)} title={t.title}>
                <Thumbnail plan={shown} />
                <span>
                  <small>
                    № {t.number} · {fmt(shown.area, 1)} м²
                  </small>
                  <strong>{t.title}</strong>
                </span>
                {chosen && current && <Check />}
              </button>
            );
          })}
        </Carousel>
      </div>

      {chosen && (
        <div className="st-summary">
          <div className="st-picked-title">
            <small>Предварительная стоимость</small>
            <strong>
              {plan.title} · {fmt(plan.area, 1)} м²
            </strong>
          </div>
          <div className="st-preview-price" aria-live="polite">
            <small>Домокомплект</small>
            <strong>{quote.sum('kit')}</strong>
          </div>
          <div className="st-preview-price" aria-live="polite">
            <small>Со сборкой</small>
            <strong>{quote.sum('assembled')}</strong>
          </div>
          <button
            type="button"
            className="st-edit"
            aria-expanded={editing}
            aria-controls="plan-editor"
            onClick={toggleEditor}
          >
            {editing ? 'Свернуть редактор' : 'Изменить планировку'} <ChevronDown />
          </button>
          <span className="st-scope">
            <button
              type="button"
              className="send-layout"
              disabled={!quote.current}
              onClick={() => sendLayout(plan, quote, onDiscuss)}
            >
              Отправить план специалисту ↗
            </button>
            По эскизу, без террасы, крыльца, мебели, доставки и отделки.
            {plan.project && ' Комплектация в каталоге может отличаться.'}
          </span>
        </div>
      )}
      {chosen && quote.current?.error && <p role="alert">{quote.current.error}</p>}
      {editing && (
        <div
          id="plan-editor"
          ref={editor}
          className="st-editor"
          role="region"
          aria-label="Редактор планировки"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.target.tagName === 'INPUT') return;
            if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
              e.preventDefault();
              history(!e.shiftKey);
            }
            if (e.key === 'Delete') change((p) => removeObject(p, selection));
          }}
        >
          <div className="st-stage">
            <div className="st-heading">
              <div>
                <strong>
                  № {plan.number} · {plan.title}
                </strong>
                <small>
                  {fmt(plan.w)} × {fmt(plan.d)} м{plan.extension ? ' + выступ' : ''} · {fmt(plan.area)} м²{' '}
                  {plan.project ? ' · Эскиз' : ''}
                </small>
              </div>
              {plan.project && (
                <a className="st-source" href={asset(plan.project.planImage)} target="_blank" rel="noreferrer">
                  3D-эскиз ↗
                </a>
              )}
              <div className="st-history">
                <button
                  disabled={!back.length}
                  title="Отменить"
                  aria-label="Отменить"
                  onClick={() => history(true)}
                >
                  <Undo2 />
                </button>
                <button
                  disabled={!forward.length}
                  title="Повторить"
                  aria-label="Повторить"
                  onClick={() => history(false)}
                >
                  <Redo2 />
                </button>
                <button
                  aria-label="Вернуть исходный план"
                  title="Вернуть исходный план"
                  onClick={() =>
                    change((p) => {
                      Object.assign(p, structuredClone(templates.find((t) => t.number === plan.number)));
                      return initialSelection(p);
                    })
                  }
                >
                  <RotateCcw />
                </button>
              </div>
            </div>
            <div className="st-tools">
              {tools.map(([key, Icon, title]) => (
                <button
                  key={key}
                  title={title}
                  aria-label={title}
                  aria-pressed={key === tool}
                  onClick={() => chooseTool(key)}
                >
                  <Icon />
                  <span>{title}</span>
                </button>
              ))}
            </div>
            <Board
              key={plan.number}
              {...{ plan, selection, tool, show, change, notify, setTool: chooseTool, select: choose }}
            />
            <div className={'st-hint' + (message ? ' st-error' : '')} role="status">
              {message ||
                (tool === 'swap'
                  ? 'Нажмите на другую комнату для обмена.'
                  : tools.find((t) => t[0] === tool)?.[3])}
            </div>
            <div className="st-options">
              {[
                ['names', 'Подписи'],
                ['furniture', 'Мебель'],
              ].map(([key, text]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={show[key]}
                    onChange={() => setShow({ ...show, [key]: !show[key] })}
                  />
                  {text}
                </label>
              ))}
              {[
                ['terrace', 'Терраса'],
                ['porch', 'Крыльцо'],
              ].map(([key, text]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={plan.decks.some((d) => d.kind === key)}
                    onChange={() => toggleDeck(key)}
                  />
                  {text}
                </label>
              ))}
            </div>
          </div>
          <div className="st-tabs">
            {[
              ['rooms', 'Комнаты'],
              ['price', 'Смета'],
            ].map(([id, name]) => (
              <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
                {name}
              </button>
            ))}
          </div>
          <aside className="st-side" data-tab={tab}>
            <div className="st-settings">
              <div className="st-fields">
                <NumberField
                  label="Длина, м"
                  value={plan.w}
                  onChange={(v) => change((p) => resizeHouse(p, v, p.d))}
                />
                <NumberField
                  label="Ширина, м"
                  value={plan.d}
                  onChange={(v) => change((p) => resizeHouse(p, p.w, v))}
                />
                <NumberField
                  label="Высота, м"
                  value={plan.height}
                  onChange={(v) =>
                    change((p) => {
                      p.height = v;
                    })
                  }
                />
              </div>
              <div className="st-section">
                <b>Комнаты</b>
                <span>
                  {roomTitle(room)} · {fmt(room.w * room.h, 1)} м²
                </span>
              </div>
              <Carousel label="Комнаты" current={plan.number + '-' + room.id}>
                {plan.rooms.map((r) => (
                  <button
                    key={r.id}
                    aria-pressed={room.id === r.id}
                    onClick={() =>
                      tool === 'swap' ? change((p) => swap(p, room.id, r.id)) : choose({ kind: 'room', id: r.id })
                    }
                  >
                    {roomTitle(r)}
                    <small>{fmt(r.w * r.h, 1)} м²</small>
                  </button>
                ))}
              </Carousel>
              <div className="st-object">
                {objectControls()}
                {!['room', 'outer'].includes(kind) && (
                  <button aria-label="Удалить выбранное" onClick={() => change((p) => removeObject(p, selection))}>
                    <Trash2 />
                  </button>
                )}
              </div>
              {tool === 'furniture' && (
                <div className="st-palette">
                  <b>Добавить в комнату</b>
                  {Object.entries(items).map(([key, [name]]) => (
                    <button
                      key={key}
                      onClick={() => {
                        setShow({ ...show, furniture: true });
                        change((p) => {
                          addFurniture(p, room.id, key);
                          return {
                            kind: 'piece',
                            id: room.id,
                            i: p.rooms.find((r) => r.id === room.id).fixtures.length - 1,
                          };
                        });
                      }}
                    >
                      <Plus />
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Quote plan={plan} onDiscuss={onDiscuss} quote={quote} />
          </aside>
        </div>
      )}
    </div>
  );
}
