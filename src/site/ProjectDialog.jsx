import {views,interior} from './project-views.js';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { asset } from './data.js';
import ResidentialPlan from './ResidentialPlan.jsx';
import ReferencePlan from './ReferencePlan.jsx';

const priceFormat = new Intl.NumberFormat('ru-RU');

function FloorPlan({ house }) {
  const zones = [
    { x: 234, y: 43, width: 162, height: 343, labelX: 315, labelY: 302, name: house.rooms[0] },
    { x: 48, y: 43, width: 178, height: 178, labelX: 137, labelY: 194, name: house.rooms[1] },
    { x: 404, y: 43, width: 168, height: 178, labelX: 488, labelY: 194, name: house.rooms[2] },
    { x: 48, y: 231, width: 178, height: 155, labelX: 137, labelY: 355, name: house.rooms[3] },
    { x: 404, y: 231, width: 168, height: 155, labelX: 488, labelY: 355, name: house.rooms[4] },
  ];
  return <figure className="floor-plan"><svg viewBox="0 0 620 500" role="img" aria-label={`Пример зонирования дома ${house.name}`}>
    <defs><pattern id="planks" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M0 0V18" stroke="#d5cbbb" strokeWidth="1" /></pattern></defs>
    <rect x="40" y="35" width="540" height="360" fill="#eee9df" stroke="#35473e" strokeWidth="9" />
    <rect x="45" y="40" width="530" height="350" fill="url(#planks)" />
    <path d="M230 40V180 M230 220V390 M400 40V170 M400 210V390 M45 225H170 M210 225H230 M400 225H475 M515 225H575" fill="none" stroke="#35473e" strokeWidth="7" />
    <path d="M85 35H175 M440 35H540 M85 395H175 M580 85V175" stroke="#a6cad1" strokeWidth="8" />
    <rect x="245" y="80" width="115" height="45" rx="4" fill="#fdfcf9" stroke="#b7ab98" /><rect x="273" y="150" width="64" height="105" rx="22" fill="#c0ac8e" />
    <rect x="80" y="70" width="100" height="95" rx="5" fill="#fff" stroke="#baa98e" /><path d="M88 93H172" stroke="#d2c8b9" strokeWidth="22" />
    <rect x="445" y="75" width="85" height="95" rx="4" fill="#fff" stroke="#baa98e" />
    <rect x="70" y="265" width="80" height="48" rx="15" fill="#fafafa" stroke="#aabcb3" />
    <rect x="430" y="255" width="80" height="65" rx="4" fill="#fff" stroke="#baa98e" />
    <g className="plan-zones">{zones.map((zone, index) => <g className="plan-room" tabIndex="0" role="group" aria-label={zone.name} key={`${zone.name}-${index}`}><title>{zone.name}</title><rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} rx="3" /><text x={zone.labelX} y={zone.labelY}>{zone.name}</text></g>)}</g>
    <rect x="210" y="401" width="220" height="63" fill="#d0b694" /><text x="320" y="440" textAnchor="middle" fontSize="15" fill="#344238">Внешняя зона</text>
  </svg><figcaption>Схема зонирования для обсуждения. Не строительный чертёж.</figcaption></figure>;
}

export default function ProjectDialog({ house, onClose, onDiscuss, onEstimate }) {
  const dialog = useRef(null);
  const [view, setView] = useState(['facade','inside','plan'][house.initialView] || 'facade');
  const [packageName, setPackageName] = useState('Домокомплект');
  const quotedPrice = packageName === 'Домокомплект' ? house.kitPrice : packageName === 'Домокомплект со сборкой' ? house.assembledPrice : null;
  useEffect(() => {
    const previous = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    dialog.current.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = oldOverflow; previous?.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className="project-dialog" aria-labelledby="project-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dialog-top"><span className="wordmark"><img src={asset('eft-logo-dark.png')} alt="ЭФТ" /><span> / </span><small>{house.category || 'Коллекция проектов'}</small></span><button className="icon-btn" aria-label="Закрыть проект" onClick={onClose}><X /></button></div>
    <div className="dialog-body"><div className={view === 'plan' ? 'dialog-visual plan-active' : 'dialog-visual'}><div className="segmented" aria-label="Вид проекта">{(house.planImage||house.scheme) ? views.map((name,i)=><button key={name} aria-pressed={view===['facade','inside','plan'][i]} onClick={()=>setView(['facade','inside','plan'][i])}>{name}</button>) : <><button aria-pressed={view === 'facade'} onClick={() => setView('facade')}>Фасад</button><button aria-pressed={view === 'plan'} onClick={() => setView('plan')}>{house.planImage || house.plan ? 'Планировка' : 'Зонирование'}</button></>}</div><div className={'dialog-view dialog-facade'+(view==='inside'?' inside-render':'')} aria-hidden={view === 'plan'}><img src={asset(view==='inside'?interior(house):house.image)} alt={`${view==='inside'?views[1]:views[0]} · ${house.name}`} /></div><div className="dialog-view dialog-plan" aria-hidden={view !== 'plan'}>{house.scheme?<figure className="aux-view"><img src={asset(house.scheme)} alt={"Зонирование "+house.name}/><figcaption>{house.planNote}</figcaption></figure>:house.planImage ? <ReferencePlan house={house} active={view === 'plan'} /> : house.plan ? <ResidentialPlan house={house} /> : <FloorPlan house={house} />}</div></div>
      <div className="dialog-info"><span className="muted">{house.mood}</span><h2 id="project-title">{house.name}</h2><p>{view === 'inside' && house.renderNote ? house.renderNote : house.description}</p>{house.id === "lotos" && <a className="btn outline" href="/projects/lotos.html#siding-preview">Примерить цвет фасада</a>}<div className="spec-row"><span>Тип проекта</span><strong>{house.tag}</strong></div><div className="spec-row"><span>Площадь и размеры</span><strong>{house.areaLabel ? house.areaLabel : house.plan ? `${house.grossArea} м² · ${house.dimensions}` : 'Уточняются'}</strong></div>{house.included ? <p className="dialog-included"><strong>В расчёт входит:</strong> {house.included}</p> : house.highlights && <ul className="project-highlights">{house.highlights.map(item => <li key={item}>{item}</li>)}</ul>}<label className="field">Комплектация<select value={packageName} onChange={(e) => setPackageName(e.target.value)}><option>Домокомплект</option><option>Домокомплект со сборкой</option><option>Индивидуальная комплектация</option></select></label><div className="project-price"><span>Стоимость комплектации</span><strong>{Number.isFinite(quotedPrice) ? `от ${priceFormat.format(quotedPrice)} ₽` : 'По запросу'}</strong></div>{house.planImage && onEstimate && <button className="btn outline" onClick={()=>onEstimate(house.id)}>Рассчитать стоимость</button>}<button className="btn primary" onClick={() => onDiscuss(`${house.name} · ${packageName}`)}>Обсудить проект<ArrowRight size={18} /></button><a className="btn outline" href="./EFT_client_questionnaire.html">Заполнить анкету</a><small className="sample-note">{house.quoteDate ? `Смета ЭФТ от ${house.quoteDate}. Итоговая цена и состав уточняются после проверки проекта специалистом.` : 'Демонстрационный проект. Визуализация, схема и состав требуют согласования.'}</small></div></div>
  </dialog>;
}
