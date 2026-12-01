import {useEffect,useState} from 'react';
import {normalizeBeamPackage,frameBeamPackageReport,BEAM_PACKAGE_SOURCE,beamBoardCountLabel} from '../calculations/frame-beam-package.js';

function Value({label,value,onChange,step=1,min=0,max}) {
 const [draft,setDraft]=useState(String(value));useEffect(()=>setDraft(String(value)),[value]);
 const finish=()=>{const n=draft.trim()===''?'':Number(draft.replace(',','.'));if(n===''||Number.isFinite(n)){if(n!==value)onChange(n);}else setDraft(String(value));};
 return <label className="field"><span>{label}</span><input aria-label={label} inputMode="decimal" type="number" step={step} min={min} max={max} value={draft} onChange={e=>setDraft(e.target.value)} onBlur={finish} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/></label>;
}
export default function BeamPackageInspector({member,onChange}) {
 const c=normalizeBeamPackage(member.beamPackage,member),report=frameBeamPackageReport(member,c);
 const patch=values=>onChange({...c,...values});
 if(!member.beamPackage)return <section><h4>Клеёная балка</h4><p>Сейчас сохранено цельное сечение {member.profile} мм.</p><button type="button" onClick={()=>patch({mode:'auto'})}>Включить пакет досок и автоподбор</button></section>;
 const number=(key,label,step=1,min=0,max)=><Value label={label} value={c[key]} step={step} min={min} max={max} onChange={v=>patch({[key]:v})}/>;
 return <section className="beam-package-inspector" aria-label="Пакет горизонтальной балки">
  <h4>Пакет досок · край SIP-потолка</h4>
  <div className="roof-editor-buttons"><button type="button" className={c.mode==='auto'?'button primary':'button secondary'} aria-pressed={c.mode==='auto'} onClick={()=>patch({mode:'auto'})}>Автоподбор</button><button type="button" className={c.mode==='manual'?'button primary':'button secondary'} aria-pressed={c.mode==='manual'} onClick={()=>patch({mode:'manual',manualCount:member.packageCount})}>Вручную</button></div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{number('boardThicknessMm','Толщина одной доски, мм',5,20,1000)}{number('boardDepthMm','Высота одной доски, мм',5,20,1000)}</div>
  <Value label="Досок в пакете" min={1} max={8} value={member.packageCount} onChange={manualCount=>patch({mode:'manual',manualCount})}/>
  <p>Сечение пакета: <b>{member.profile} мм</b>. Доски стоят рядом на ребре. {c.mode==='manual'?'Количество задано вручную.':'Количество пересчитывается при изменении длины и исходных данных.'}</p>
  <details open={report.status==='missing'}><summary>Данные для автоподбора</summary>
   {number('lineLoadKNperM','Полная погонная нагрузка, кН/м',.1,0)}
   <small>Нагрузка от потолка, отделки и самой балки, приведённая к погонному метру. Одна балка между двумя опорами, равномерная нагрузка.</small>
   <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{number('bearingLeftMm','Опирание начала, мм',10,1)}{number('bearingRightMm','Опирание конца, мм',10,1)}</div>
   {number('designBendingMPa','Расчётное сопротивление изгибу, МПа',.1,.01)}{number('designShearMPa','Расчётное сопротивление срезу, МПа',.1,.01)}{number('elasticModulusMPa','Модуль упругости древесины, МПа',100,1)}{number('deflectionLimitRatio','Допустимый прогиб: L /',10,1)}
  </details>
  <p role="status">{report.message}{report.status==='missing'?` В модели: ${beamBoardCountLabel(member.packageCount)}; автоматический подбор ещё не выполнен.`:''}</p>
  {report.check?<p>Прогиб: {report.check.demand.deflectionMM.toFixed(1)} мм из {report.check.userProvidedLimits.allowedDeflectionMM.toFixed(1)} мм. {report.check.preliminarySectionScreen==='WITHIN_INPUT_LIMITS'?'По введённым значениям изгиб, срез и прогиб в пределах.':'Текущий пакет не проходит введённые условия.'}</p>:null}
  <small>Предварительный подбор сечения. Клеевое соединение, устойчивость и опорные узлы проверяются отдельно. <a href={BEAM_PACKAGE_SOURCE} target="_blank" rel="noreferrer">Формулы: Wood Handbook, глава 9</a>.</small>
 </section>;
}
