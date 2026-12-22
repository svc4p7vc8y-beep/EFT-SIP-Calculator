import {useLayoutEffect, useRef, useState} from 'react';
import {Box, ListTree} from 'lucide-react';
import {EstimateIcon} from './WorkspaceIcons.jsx';
import {navIcons} from './ProjectIcons.jsx';
import {desktopLayout, dividerWidth, resizePanes, togglePane, toolRailWidth} from '../planner/pane-layout.js';
import '../styles/desktop-plan-views.css';

const titles = {plan:'План', model:'3D', estimate:'Смета', parameters:'Параметры'};
const icons = {plan:navIcons.plan, model:Box, estimate:EstimateIcon, parameters:ListTree};
const storageKey = 'eft-plan-pane-widths';

export function useDesktopViews(shellRef, enabled, fullscreen, editingPartitions=false) {
  const [normal, setNormal] = useState(['plan','parameters']);
  const [editing, setEditing] = useState(null);
  const [width, setWidth] = useState(0);
  const focus=editingPartitions&&width>0&&width<=1200;
  const visible=focus?(editing||['plan']):normal;
  const setVisible=updater=>focus?setEditing(old=>updater(old||['plan'])):setNormal(updater);
  useLayoutEffect(()=>{if(!editingPartitions)setEditing(null)},[editingPartitions]);
  const [saved, setSaved] = useState(() => {
    try { return {inspector: Math.min(620,Math.max(280,Number(localStorage.getItem('eft-plan-inspector-width'))||360)),
      ...JSON.parse(localStorage.getItem(storageKey))}; } catch { return {}; }
  });
  const drag = useRef(null);
  const key = visible.join('-');
  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!enabled || !shell) return;
    const measure = () => setWidth(shell.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(shell);
    measure();
    return () => observer.disconnect();
  }, [enabled, fullscreen, shellRef]);

  const layout = desktopLayout(width, visible, saved[key], saved.inspector);
  const toggle = id => setVisible(current => togglePane(current,id));
  const show = id => setVisible(current => current.includes(id) ? current : togglePane(current,id));
  function resize(start,index,delta) {
    const next = {...saved, [key]:resizePanes(start,index,delta)};
    setSaved(next);
    return next;
  }
  function persist(next) {
    try { localStorage.setItem(storageKey,JSON.stringify(next)); } catch { /* session only */ }
  }
  const hasPlan = visible.includes('plan');
  const column = i => (hasPlan ? 2 : 1) + 2*i;
  const style = {
    '--desktop-columns': (hasPlan ? toolRailWidth+'px ' : '') +
      layout.sizes.map(size => size+'px').join(' '+dividerWidth+'px '),
    ...Object.fromEntries(visible.map((id,i)=>['--column-'+id,column(i)]))
  };
  const dividers = visible.slice(1).map((id,i) => (
    <div key={key+i} className="plan-pane-resizer desktop-divider" role="separator" tabIndex={0}
      aria-label={titles[visible[i]]+' и '+titles[id]} aria-orientation="vertical"
      aria-valuenow={Math.round(100*layout.sizes[i]/(layout.sizes[i]+layout.sizes[i+1]||1))}
      style={{gridColumn:column(i)+1}}
      onPointerDown={event=>{
        if (!event.isPrimary || event.button!==0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current={layout,x:event.clientX,id:event.pointerId};
      }}
      onPointerMove={event=>{
        const start=drag.current;
        if(start?.id===event.pointerId) start.next=resize(start.layout,i,event.clientX-start.x);
      }}
      onLostPointerCapture={event=>{
        if(drag.current?.id!==event.pointerId) return;
        if(drag.current.next) persist(drag.current.next);
        drag.current=null;
      }}
      onKeyDown={event=>{
        if(!['ArrowLeft','ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        persist(resize(layout,i,event.key==='ArrowRight'?20:-20));
      }}/>
  ));
  return {visible, toggle, show, style, dividers};
}

export function DesktopPlanViews({visible,toggle}) {
  return <div className="desktop-view-picker" role="group" aria-label="Области рабочего поля">
    {['plan','estimate','model','parameters'].map(id=>{
      const Icon=icons[id], active=visible.includes(id);
      const replaced=visible.find(v=>!togglePane(visible,id).includes(v));
      const title=active ? (visible.length===1?'Оставьте хотя бы одну область':'Скрыть '+titles[id])
        : 'Показать '+titles[id]+(replaced?' вместо «'+titles[replaced]+'»':'');
      return <button key={id} type="button" aria-pressed={active} disabled={active&&visible.length===1}
        aria-label={titles[id]} title={title} onClick={()=>toggle(id)}>
        <Icon size={19}/><span>{titles[id]}</span>
      </button>;
    })}
  </div>;
}
