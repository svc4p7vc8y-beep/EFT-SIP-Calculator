import {useEffect,useState} from 'react';
import {normalizeBeamPackage,beamPackageSection} from '../calculations/frame-beam-package.js';
import {beamBoardOptions,beamBoardCatalog} from '../calculations/beam-board-catalog.js';
function Value({label,value,onChange,step=1,min=0,max}) {
 const [draft,setDraft]=useState(String(value));useEffect(()=>setDraft(String(value)),[value]);
 const finish=()=>{const n=draft.trim()===''?'':Number(draft.replace(',','.'));if(n!==''&&Number.isFinite(n)){if(n!==value)onChange(n);}else setDraft(String(value));};
 return <label className="field"><span>{label}</span><input aria-label={label} inputMode="decimal" type="number" step={step} min={min} max={max} value={draft} onChange={e=>setDraft(e.target.value)} onBlur={finish} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/></label>;
}
export function BeamPackageSketch({settings}) {
 const s=beamPackageSection(settings),scale=Math.min(90/s.width,65/s.height),w=s.boardWidth*scale,h=s.boardHeight*scale;
 return <svg viewBox="0 0 110 85" style={{width:'100%',height:85}} role="img" aria-label={`Сечение пакета ${s.width} на ${s.height} мм`}>{Array.from({length:s.settings.manualCount},(_,i)=><rect key={i} x={(110-s.width*scale)/2+(s.settings.stackAxis==='width'?i*w:0)} y={(85-s.height*scale)/2+(s.settings.stackAxis==='height'?i*h:0)} width={w} height={h} fill="#dbc293" stroke="#59492e" strokeWidth="1.2"/>)}</svg>;
}
export default function BeamPackageInspector({member,onChange,project}) {
 const c=normalizeBeamPackage(member.beamPackage,member),section=beamPackageSection(c),options=beamBoardOptions(project),quote=beamBoardCatalog(project,member);
 const patch=values=>onChange({...c,...values});
 if(!member.beamPackage)return <section><h4>Ручная балка из досок</h4><p>Сохранённое сечение: {member.profile} мм.</p><button type="button" onClick={()=>patch({mode:'manual'})}>Собрать пакет вручную</button></section>;
 const choice=(key,value,label)=><button type="button" aria-label={label} style={{whiteSpace:'normal',padding:6}} aria-pressed={c[key]===value} className={c[key]===value?'button primary':'button secondary'} onClick={()=>patch({[key]:value})}><BeamPackageSketch settings={{...c,[key]:value}}/>{label}</button>;
 return <section className="beam-package-inspector" aria-label="Ручной пакет горизонтальной балки">
  <h4>Балка из досок · вручную</h4>
  <h5>Положение досок</h5><div className="roof-editor-buttons">{choice('boardOrientation','edge','На ребро')}{choice('boardOrientation','flat','Плашмя')}</div>
  <h5>Направление набора</h5><div className="roof-editor-buttons">{choice('stackAxis','width','Горизонтально · в ряд')}{choice('stackAxis','height','Вертикально · стопкой')}</div>
  <Value label="Досок в пакете" min={1} max={8} value={member.packageCount} onChange={manualCount=>patch({manualCount})}/>
  <h5>Строганые доски</h5><div className="roof-editor-buttons">{options.filter(o=>o.finish==='planed').map(o=><button key={o.key} type="button" aria-pressed={c.finish===o.finish&&c.boardThicknessMm===o.thickness&&c.boardDepthMm===o.depth} onClick={()=>patch({boardThicknessMm:o.thickness,boardDepthMm:o.depth,finish:o.finish,userMaterialChosen:true})}>{o.label}</button>)}</div>
  <details><summary>Все сечения из прайса</summary><div className="roof-editor-buttons">{options.filter(o=>o.finish!=='planed').map(o=><button key={o.key} type="button" onClick={()=>patch({boardThicknessMm:o.thickness,boardDepthMm:o.depth,finish:o.finish,userMaterialChosen:true})}>{o.label}</button>)}</div></details>
  <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}><Value label="Толщина одной доски, мм" min={10} max={1000} value={c.boardThicknessMm} onChange={boardThicknessMm=>patch({boardThicknessMm})}/><Value label="Ширина одной доски, мм" min={10} max={1000} value={c.boardDepthMm} onChange={boardDepthMm=>patch({boardDepthMm})}/></div>
  <label><input type="checkbox" checked={c.finish==='planed'} onChange={e=>patch({finish:e.target.checked?'planed':'project',userMaterialChosen:true})}/> Строганая доска</label>
  <p>Длина каждой доски: <b>{Math.round(Math.hypot(member.x2-member.x1,member.y2-member.y1,member.z2-member.z1))} мм</b>. Меняется в поле «Длина элемента».</p>
  <p>Сечение пакета: <b>{section.width} × {section.height} мм</b> (ширина × высота). Количество досок сохраняется при изменении длины.</p>
  <small>{quote?`${quote.name} · ${quote.price} ₽/${quote.unit}`:'Для этого сечения и вида доски в прайсе нет цены. Добавьте позицию в прайс; подмена другим материалом не выполняется.'}</small>
 </section>;
}
