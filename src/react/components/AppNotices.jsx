import { Children, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { Bell, CircleAlert, X } from 'lucide-react';

export default function AppNotices({ children, onPrices }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const id = useId();
  const items = Children.toArray(children).filter(isValidElement);
  const count = items.length;
  const label = count ? `Предупреждения и прайсы • ${count}` : 'Предупреждения и прайсы';

  useEffect(() => {
    if (!open) return;
    const outside = e => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    const escape = e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  return <div className="app-notices" ref={root}>
    <button type="button" ref={trigger} className="notice-toggle" data-empty={!count} aria-label={label}
      aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
      {count ? <CircleAlert aria-hidden="true" size={27} strokeWidth={2.2}/> : <Bell aria-hidden="true" size={22}/>}
      {count > 1 && <span aria-hidden="true">{count}</span>}
    </button>
    <span className="visually-hidden" role="status">{count ? label : ''}</span>
    <section id={id} className="notice-panel" hidden={!open} aria-label="Предупреждения и прайсы">
      <header>
        <strong>Предупреждения и прайсы</strong>
        <button type="button" aria-label="Закрыть предупреждения" onClick={() => {
          setOpen(false);
          trigger.current?.focus();
        }}><X size={20}/></button>
      </header>
      <div className="notice-list" onClick={event => {
        if (event.target.closest('[data-close-notices]')) setOpen(false);
      }}>
        {count ? items : <p>Новых предупреждений нет.</p>}
      </div>
      <footer>
        <button type="button" className="button secondary" onClick={() => {
          setOpen(false);
          onPrices();
        }}>Открыть прайс-лист</button>
      </footer>
    </section>
  </div>;
}
