import {useState} from 'react';
import {portalCandidates,checkPortal,installPortal,removePortal} from '../calculations/opening-portal.js';

export default function OpeningPortal({project,report,commit,calculation,pending}){
  const [picked,setPicked]=useState(0),[position,setPosition]=useState('');
  const [error,setError]=useState('');
  const saved=project.settings.productionCutting.openingPortal;
  const assembly=report?.assembly,options=portalCandidates(project,assembly);
  if(!saved&&!options.length)return null;
  const c=options[picked]||options[0];
  const right=saved?.right??(position===''?c.x+1500:Number(position));
  const {start,finish,left,y}=saved||c;
  const problem=saved?assembly?.portalError||calculation.roof.portalError:checkPortal(c,right,assembly);
  const oldPile=assembly?.housePileAxes.some(p=>p[0]===right&&p[1]===y);
  const rows=calculation.lines.filter(l=>l.id.startsWith('roof:portal-b-'));
  const detail=assembly?.members.filter(m=>m.portal)||[];
  function change(){
    try{
      setError('');
      // Validate before writing to history, then save the pile and frame together.
      if(!saved)installPortal(structuredClone(project),assembly,c,right);
      commit(next=>saved?removePortal(next):installPortal(next,assembly,c,right));
    }catch(e){setError(e.message)}
  }
  return <section className="cut-card" aria-label="Усиление прохода Б">
    <h3>Усиление прохода · вариант Б</h3>
    {!saved&&options.length>1&&<label>Примыкание прогонов <select value={picked} onChange={e=>{setPicked(+e.target.value);setPosition('');setError('')}}>
      {options.map((v,i)=><option key={i} value={i}>Проём {v.finish-v.start} мм · X {v.x} · Y {v.y}</option>)}
    </select></label>}
    <p>Проход {finish-start} мм без смещения. Ось обвязки Y {y} мм. Левая свая X {left} мм.</p>
    {!saved&&<label>Правая опора X, мм <input type="number" step="1" min={finish+75} max={Math.min(c.maxX,left+5850)} value={position} placeholder={String(c.x+1500)} onChange={e=>{setPosition(e.target.value);setError('')}}/></label>}
    <p>{saved?'Правая опора X '+right+' мм':oldPile?'Правая свая уже есть':'Добавится одна свая под правой стойкой'} · между стойками по осям {right-left} мм.</p>
    <p>Две стойки и короткая под коньком по 3 × 50×150 мм. Балка 3 × 50×200 мм. Низ балки на 50 мм выше стены. Сборка входит в монтаж каркаса.</p>
    {saved&&!pending&&detail.length>0&&<>
      <b>В раскрое {detail.length} деталей</b>
      {rows.map(l=><div key={l.id}>{l.name} · {l.qty} м³ · {(l.qty*l.price).toLocaleString('ru-RU')} ₽</div>)}
      <p>Проверьте сваю и работы в разделе «Фундамент». Для просмотра в 3D нажмите «Усиление Б».</p>
    </>}
    <p>Предварительная схема. До изготовления конструктор должен проверить сечения, соединения, передачу нагрузки через пол и обвязку и допустимое расстояние между сваями.</p>
    {(error||problem)&&<p role="alert">{error||problem}</p>}
    <button type="button" disabled={pending||(!saved&&!!problem)} onClick={change}>{saved?'Убрать усиление Б':'Применить вариант Б'}</button>
    {saved?.pileId&&<small> При снятии усиления добавленная свая тоже убирается, если её не переместили и к ней не привязали площадку.</small>}
  </section>;
}
