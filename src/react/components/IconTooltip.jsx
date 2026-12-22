import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const controls = [
  '[data-icon-label]', 'button[aria-label]', 'button[title]', '.icon-button',
  '.drawing-tool-rail button', '.workbench-view-icons button',
].join(',');

export function IconTooltip() {
  const ref = useRef(null);
  useEffect(() => {
    const tip = ref.current;
    let current, originalTitle;
    function hide() {
      if (current && originalTitle && !current.hasAttribute('title')) current.title = originalTitle;
      tip.hidden = true;
      current = null;
    }
    function move(x, y) {
      if (!current) return;
      tip.style.left = Math.max(4, Math.min(x + 13, innerWidth - tip.offsetWidth - 6)) + 'px';
      tip.style.top = Math.max(4, y + 20 + tip.offsetHeight > innerHeight
        ? y - tip.offsetHeight - 10 : y + 20) + 'px';
    }
    function show(event) {
      if (event.pointerType === 'touch') return;
      const target = event.target.closest?.(controls);
      if (!target || target === current) return;
      hide();
      if (target.closest('.pd-head,.pd-foot') && target.innerText.trim() && parseFloat(getComputedStyle(target).fontSize)) return;
      const label = target.dataset.iconLabel || target.getAttribute('aria-label') || target.title;
      if (!label || !target.querySelector('svg,i.project-symbol')) return;
      if (event.type === 'focusin' && !event.target.matches(':focus-visible')) return;
      originalTitle = target.title;
      if (originalTitle) target.removeAttribute('title');
      current = target;
      tip.textContent = label;
      tip.hidden = false;
      if (event.type === 'focusin') {
        const rect = target.getBoundingClientRect();
        move(rect.left, rect.bottom - 14);
      } else move(event.clientX, event.clientY);
    }
    function leave(event) {
      if (current && !current.contains(event.relatedTarget)) hide();
    }
    const handlers = {
      pointerover:show, pointerout:leave, pointermove:e=>move(e.clientX,e.clientY),
      focusin:show, focusout:hide, pointerdown:hide, scroll:hide,
      keydown:e=>{ if (e.key === 'Escape') hide(); },
    };
    for (const [name, handler] of Object.entries(handlers)) document.addEventListener(name,handler,true);
    window.addEventListener('blur',hide);
    return () => {
      hide();
      for (const [name, handler] of Object.entries(handlers)) document.removeEventListener(name,handler,true);
      window.removeEventListener('blur',hide);
    };
  }, []);
  return createPortal(<div hidden ref={ref} role="tooltip" className="icon-name-tooltip"/>, document.body);
}
