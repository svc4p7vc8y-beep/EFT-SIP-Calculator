import {createPortal} from 'react-dom';
import {useEffect,useRef} from 'react';
import {Box,ChevronDown,Layers,Paintbrush,PanelTop,Triangle,TriangleAlert,X} from 'lucide-react';
import {toolIcons,navIcons,modelIcons} from './ProjectIcons.jsx';
import {toggleLayerGroup} from '../planner/plan-layer-visibility.js';
import '../styles/model-layers.css';

const groups=[
  ['Этажи · без крыши и фундамента',Layers,['storey1','storey2','storey3']],
  ['Фундамент',toolIcons.pile,['foundation','piles','binding','plinthFinish']],
  ['Стены и проёмы',navIcons.plan,['walls','partitions','gables','windows','doors','existingBuilding']],
  ['Перекрытия',PanelTop,['floor','interfloor','ceiling']],
  ['Каркас кровли',Triangle,['supports','portalB','mauerlat','roofTimbers','rafters','trussTemplates','roof','counterLaths','laths']],
  ['Покрытие кровли',navIcons.roof,['roofSurface','roofMembrane','roofCover','sheetCover','flatOsb','flatCsp','waterproofing','flashing','parapet','drains','soffit']],
  ['Террасы и крыльцо',toolIcons.terrace,['platforms','platformRoof']],
  ['Отделка и изоляция',Paintbrush,['facadeFinish','facadeInsulation','windBarrier','vaporBarrier','interiorFinish','floorFinish','ceilingFinish']],
  ['Проверка раскроя',TriangleAlert,['blockers']]
];
const known=new Set(groups.flatMap(([, ,ids])=>ids));

export default function ModelLayers({layers,hidden,setHidden,display,setDisplay,close,children}){
  const dialog=useRef(null);
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  const extra=Object.keys(layers).filter(id=>!known.has(id));
  const toggle=(ids,visible)=>setHidden(old=>toggleLayerGroup(old,ids,visible));
  const all=Object.keys(layers);
  return createPortal(<dialog ref={dialog} className="eft-layer-dialog" aria-label="Слои 3D" onCancel={e=>{e.preventDefault();close();}}
    onClick={e=>{if(e.target===dialog.current)close();}} onKeyDown={e=>e.stopPropagation()}>
    <section>
      <header><Layers/><h2>Слои 3D</h2><button type="button" aria-label="Закрыть слои" onClick={close}><X/></button></header>
      <div className="eft-layer-options">
        <div className="eft-display-mode">
          {[['solid','Панели и каркас'],['frame','Каркас'],['transparent','Прозрачные']].map(([id,name])=>{
            const Icon=modelIcons[id];
            return <button type="button" key={id} aria-pressed={display===id} onClick={()=>setDisplay(id)}><Icon size={24}/>{name}</button>;
          })}
        </div>
        <label><Layers size={18}/>Все слои<input type="checkbox" checked={all.every(id=>!hidden.includes(id))}
          ref={el=>{if(el)el.indeterminate=all.some(id=>hidden.includes(id))&&all.some(id=>!hidden.includes(id));}}
          onChange={e=>toggle(all,e.target.checked)}/></label>
        {children}
        {[...groups,['Прочее',Box,extra]].map(([name,Icon,keys])=>{
          const ids=keys.filter(id=>layers[id]);
          const count=ids.filter(id=>!hidden.includes(id)).length;
          if(!ids.length)return null;
          return <details open key={name}>
            <summary><Icon size={24}/>{name}<small>{count} / {ids.length}</small><ChevronDown size={18}/></summary>
            {ids.map(id=><label key={id}>{layers[id]}<input type="checkbox" checked={!hidden.includes(id)} onChange={e=>toggle([id],e.target.checked)}/></label>)}
          </details>;
        })}
      </div>
    </section>
  </dialog>,document.body);
}
