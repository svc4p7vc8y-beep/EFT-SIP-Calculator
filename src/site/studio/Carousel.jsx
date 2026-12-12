import { useRef, useLayoutEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Carousel({ children, label, current }) {
  const ref = useRef(),
    drag = useRef(null);
  function scroll(direction) {
    const el = ref.current;
    el.scrollBy({
      left: direction * Math.max(el.clientWidth * 0.8, el.firstElementChild?.offsetWidth || 0),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  useLayoutEffect(() => {
    const el = ref.current;
    function reveal() {
      const active = el.querySelector('[aria-pressed=true]');
      if (!active) {
        el.scrollLeft = 0;
        return;
      }
      const start = active.offsetLeft,
        end = start + active.offsetWidth;
      if (start < el.scrollLeft || end > el.scrollLeft + el.clientWidth)
        el.scrollLeft = start - (el.clientWidth - active.offsetWidth) / 2;
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    return () => observer.disconnect();
  }, [current]);
  function down(e) {
    drag.current = null;
    if (e.button !== 0 || e.pointerType === 'touch') return;
    drag.current = { x: e.clientX, left: ref.current.scrollLeft };
  }
  function move(e) {
    const d = drag.current;
    if (!d || !e.buttons) return;
    const delta = d.x - e.clientX;
    if (Math.abs(delta) > 4 && !d.moved) {
      d.moved = true;
      ref.current.setPointerCapture(e.pointerId);
      ref.current.classList.add('st-drag');
    }
    if (d.moved) ref.current.scrollLeft = d.left + delta;
  }
  function end() {
    ref.current.classList.remove('st-drag');
  }
  return (
    <div className="st-carousel" aria-label={label} role="group">
      <button aria-label={label + ' назад'} onClick={() => scroll(-1)}>
        <ChevronLeft />
      </button>
      <div
        ref={ref}
        className="st-track"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onClickCapture={(e) => {
          if (drag.current?.moved && e.detail) {
            e.stopPropagation();
            e.preventDefault();
          }
          drag.current = null;
        }}
      >
        {children}
      </div>
      <button aria-label={label + ' вперёд'} onClick={() => scroll(1)}>
        <ChevronRight />
      </button>
    </div>
  );
}
