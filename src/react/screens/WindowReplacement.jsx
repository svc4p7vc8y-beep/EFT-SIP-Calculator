import {useMemo,useState} from 'react';
import {createPortal} from 'react-dom';
import {Replace} from 'lucide-react';
import {useProject} from '../state/ProjectContext.jsx';
import {replaceWindowForOpening} from '../state/window-opening-link.js';
import {glazingTitle} from '../state/window-products.js';
import {leafCaption,libraryCost,libraryGroup,selectedWindowCost,windowForReplacement} from '../state/window-library.js';
import {LibraryDialog,Sketch,windowPriceLabel as rub} from './WindowLibrary.jsx';

export default function WindowReplacement({opening,calculation,showSketch=true}){
 const {project,commit}=useProject();
 const [open,setOpen]=useState(false);
 const current=useMemo(()=>windowForReplacement(project,opening),[project,opening]);
 const linked=project.windowProducts.some(item=>item.openingId===opening.id);
 const preview=current&&libraryCost(project,current);
 const cost=selectedWindowCost(calculation,opening.id,preview&&{
   unit:preview.price.unitRub,quantity:current.quantity,estimated:preview.price.estimated,
   subtotal:preview.price.unitRub==null?null:preview.price.unitRub*current.quantity,
   installation:preview.labor
 });
 const choose=product=>{
   commit(next=>replaceWindowForOpening(next,product));
   setOpen(false);
 };
 return <div className="wl-launch wl-replace">
  <div className="wl-replace-head">
   {showSketch&&linked&&<Sketch p={current}/>}
   <div><span>{linked?glazingTitle(current):'Окно по площади проёма'}</span>
    {linked&&<small>{leafCaption(current)}</small>}
    <strong>{rub(cost.unit)}{cost.unit!=null&&' / шт.'}</strong>
    <small>{!cost.included?'Вне сметы · ориентир':current?.geometryPriceReview?'Нужно подтвердить цену':cost.estimated?'Ориентировочная цена':'Цена в смете'}</small>
   </div>
  </div>
  {linked&&preview.price.warning&&<small className="wl-caution">У образца другое число открывающихся створок.</small>}
  {cost.included&&<div className="wl-replace-prices">
   <div><span>{cost.reference?'Монтаж (справочно)':'Монтаж'}</span><b>{cost.installation==null?'Вне сметы':rub(cost.installation)}</b></div>
   {cost.total!=null&&<div><span>С монтажом{cost.quantity!==1&&' · '+cost.quantity+' шт.'}</span><b>{rub(cost.total)}</b></div>}
  </div>}
  {current?<button type="button" className="wl-open" onClick={()=>setOpen(true)}><Replace size={17}/>Заменить из библиотеки</button>
   :<span>Выберите форму в конструкторе окон и фасадов.</span>}
  {open&&current&&createPortal(<LibraryDialog project={project} current={current} opening={opening}
    byArea={!linked} previousUnit={cost.unit} initial={libraryGroup(current)} close={()=>setOpen(false)} choose={choose}/>,document.body)}
 </div>;
}
