import {planOpeningBatches,facadeOpeningDimensions} from '../calculations/opening-dimensions.js';
import {PlanOpeningDimensions,OpeningTable} from '../components/OpeningDimensions.jsx';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Plus,Printer,Download,Share2,ArrowUp,ArrowDown,Trash2,Undo2,Redo2} from 'lucide-react';
import {useProject} from '../state/ProjectContext.jsx';
import {ScreenHeader} from '../components/ui.jsx';
import {PrintPlanDiagram} from '../components/PrintProjectDiagrams.jsx';
import {FacadePrintDrawing} from '../components/FacadePrintDrawing.jsx';
import {FACADE_SIDES} from '../calculations/house-elevations.js';
import {ASSIGNMENT_TYPES,normalizeTechnicalAssignment,applyAssignmentType,refreshAssignmentSources,assignmentSources,assignmentIssues,assignmentScopeLabel} from '../state/technical-assignment.js';
import {downloadProjectBlob} from '../storage/save-project-file.js';
import '../styles/technical-assignment.css';
const headers=[['title','Название документа'],['project','Проект'],['appendix','Номер приложения'],['contract','Номер договора'],['contractDate','Дата договора'],['date','Дата ТЗ'],['revision','Редакция проекта / сметы'],['customer','Заказчик'],['contractor','Исполнитель'],['address','Адрес строительства'],['purpose','Назначение'],['useMode','Режим эксплуатации']];
const uid=()=>globalThis.crypto?.randomUUID?.()||`tz-${Date.now()}-${Math.random()}`;
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const TZ_PRINT_CSS=`@page{size:A4;margin:15mm}body{margin:0;background:white;color:#111}.tz-document{max-width:180mm;margin:0 auto}.tz-document-block{font:12pt/1.3 'Times New Roman',serif;color:#111;background:white;margin:0 0 5mm;white-space:normal;overflow-wrap:anywhere}.tz-document-block h1{font:700 19pt/1.2 'Times New Roman',serif;margin:4mm 0}.tz-document-block h2{font:700 14pt/1.2 'Times New Roman',serif;margin:4mm 0 2mm;break-after:avoid}.tz-document-block p{margin:2mm 0;white-space:pre-wrap}.tz-document-block table{border-collapse:collapse;width:100%;table-layout:fixed;font:11pt/1.3 'Times New Roman',serif}.tz-document-block th,.tz-document-block td{border:1px solid #bbb;padding:2mm;vertical-align:top;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere}.tz-document-block th{background:#eee;font-weight:bold}.tz-document-block th:first-child{width:27%}.tz-document-block th.scope{width:17%}.tz-document-block thead{display:table-header-group}.tz-document-block tr{break-inside:avoid}.tz-document-block .project-scheme-preview{width:100%;height:50mm;display:block}.tz-signatures{display:flex;gap:15mm;break-inside:avoid}.tz-signatures>div{flex:1}.tz-signature-space{height:18mm}.tz-signatures p{margin:0}
.tz-drawing-sheet{break-before:page;break-inside:avoid;page-break-before:always}.tz-drawing-sheet svg{display:block;width:100%;height:auto;max-height:210mm}.tz-drawing-sheet .print-plan-svg text{text-anchor:middle}.tz-drawing-sheet .print-plan-svg .print-house-dimensions text{font-size:23px;font-weight:bold}
.tz-drawing-sheet .tz-facade-svg{height:auto;max-height:180mm}.tz-opening-table th:first-child{width:12%}.tz-opening-table th:nth-child(2){width:18%}.tz-opening-table th:nth-child(3){width:24%}.tz-opening-table{font-size:12pt!important}.tz-print-toolbar{padding:12px;background:#eef5e8;font:14px Arial;display:flex;gap:15px;align-items:center}@media print{.tz-print-toolbar{display:none}.tz-document{max-width:none}}`;
function printableDocumentMarkup(root){
 const copy=root.cloneNode(true),originals=root.querySelectorAll('svg,svg *'),clones=copy.querySelectorAll('svg,svg *');
 const properties=['fill','fill-opacity','stroke','stroke-width','stroke-dasharray','stroke-opacity','opacity','paint-order','font-family','font-size','font-weight','text-anchor','vector-effect'];
 originals.forEach((node,i)=>{const style=getComputedStyle(node);for(const name of properties){const value=style.getPropertyValue(name);if(value)clones[i].style.setProperty(name,value);}});
 return copy.outerHTML;
}
function DocumentView({doc,project,documentRef,facades,openingData={walls:[],openings:[],issues:[]}}){
 const blank='________________________';
 return <article ref={documentRef} className="tz-document" aria-label="Предпросмотр технического задания">
  <section className="tz-document-block"><p>Приложение №{doc.header.appendix||'____'} к договору №{doc.header.contract||'____'} от {doc.header.contractDate||'____________'}</p><h1>{doc.header.title}</h1><p>{ASSIGNMENT_TYPES.find(([id])=>id===doc.type)?.[1]}</p><p><b>{doc.header.project}</b></p><p>Дата: {doc.header.date||blank}. Редакция: {doc.header.revision||blank}.</p></section>
  <section className="tz-document-block" data-pdf-table-section><table><tbody>{headers.filter(([key])=>['customer','contractor','address','purpose','useMode'].includes(key)).map(([key,label])=><tr key={key}><td>{label}</td><td>{doc.header[key]||blank}</td></tr>)}</tbody></table></section>
  {doc.sections.filter(s=>s.enabled).map((section,index)=><section key={section.id} className="tz-document-block" data-pdf-table-section><h2>{index+1}. {section.title}</h2><table><thead><tr><th>Параметр / раздел</th><th>Согласованное описание</th>{doc.showScope?<th className="scope">Состав заказа</th>:null}</tr></thead><tbody>{section.rows.filter(r=>r.enabled).map(row=><tr key={row.id}><td>{row.label||blank}</td><td>{row.value||blank}{row.notes?<p>{row.notes}</p>:null}</td>{doc.showScope?<td>{assignmentScopeLabel(row.scope)}</td>:null}</tr>)}</tbody></table></section>)}
  <section className="tz-document-block">
   {doc.note?<><h2>Дополнительные условия</h2><p>{doc.note}</p></>:null}
   {doc.showSignatures?<div className="tz-signatures"><div><b>Заказчик</b><div className="tz-signature-space"/><p>{blank}<br/>Подпись / Ф. И. О.<br/>Дата: __________________</p></div><div><b>Исполнитель</b><div className="tz-signature-space"/><p>{blank}<br/>Подпись / Ф. И. О.<br/>Дата: __________________</p></div></div>:null}
  </section>
  {doc.showPlan?[project.plan,...(project.upperFloors||[])].slice(0,Math.max(1,Number(project.meta?.floors)||1)).flatMap((plan,index)=>planOpeningBatches(openingData,index+1).flatMap((rows,page)=>[
   <section key={`plan-${index}-${page}`} className="tz-document-block tz-drawing-sheet" data-pdf-new-page><h2>План {index+1} этажа — размеры и привязки проёмов{page?` (лист ${page+1})`:''}</h2><PrintPlanDiagram project={project} plan={plan} pileSettings={project.settings.piles} roofSettings={project.settings.roof} options={{showPiles:false,showBinding:false,showRoof:false,showDimensions:true,showRooms:true,showOpenings:true,showPlatforms:index===0,showLegend:false,sheetView:{width:1000,height:850,margin:220},dimensionFontSize:23,labelScale:1.35}} renderOpeningDimensions={props=><PlanOpeningDimensions {...props} rows={rows} data={openingData}/>}/><p>Размеры в миллиметрах. Каждая строка у края плана относится к своей марке проёма. А и Б — обозначенные торцы стены; цепочка показывает отступ, ширину проёма и оставшийся участок стены.</p></section>,
   rows.length?<section key={`plan-table-${index}-${page}`} className="tz-document-block" data-pdf-table-section><h2>Проёмы плана {index+1} этажа</h2><OpeningTable rows={rows}/></section>:null
  ])):null}
  {doc.facadeSides.flatMap(side=>{
   if(!facades?.[side])return [];
   const visible=facadeOpeningDimensions(openingData,side),pages=Math.max(1,Math.ceil(visible.length/3));
   return Array.from({length:pages},(_,page)=>{const rows=visible.slice(page*3,page*3+3);return [
    <section key={`${side}-${page}`} className="tz-document-block tz-drawing-sheet" data-pdf-new-page><h2>Фасад — {FACADE_SIDES.find(([id])=>id===side)?.[1]}{page?` (лист ${page+1})`:''}</h2><FacadePrintDrawing drawing={facades[side]} side={side} openings={rows} dimensions={(project.settings.productionCutting?.drawingDimensions?.[`facade:${side}`]||[]).filter(d=>Array.isArray(d.a)&&Array.isArray(d.b)&&[...d.a,...d.b].every(Number.isFinite))}/><p>Размеры в миллиметрах. Привязки слева и справа даны по соответствующему участку стены. Вертикальные цепочки справа — высота проёма и низ от пола этажа. Общий габарит включает видимые свесы, основание и террасы.</p></section>,
    rows.length?<section key={`${side}-table-${page}`} className="tz-document-block" data-pdf-table-section><h2>Проёмы фасада</h2><OpeningTable rows={rows} facade/></section>:null
   ];}).flat();
  })}
  {openingData.issues?.length?<section className="tz-document-block"><h2>Уточнение привязок</h2>{openingData.issues.map((issue,i)=><p key={i}>{issue}</p>)}</section>:null}


 </article>;
}
export default function TechnicalAssignmentScreen(){
 const {project,commit,undo,redo,canUndo,canRedo}=useProject();
 const doc=useMemo(()=>normalizeTechnicalAssignment(project.technicalAssignment,project),[project]);
 const sources=useMemo(()=>assignmentSources(project),[project]);
 const issues=useMemo(()=>assignmentIssues(doc,project),[doc,project]);
 const [mode,setMode]=useState('edit'),[selected,setSelected]=useState('geometry'),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const documentRef=useRef(null);
 const drawingKey=JSON.stringify({...project,technicalAssignment:undefined,savedAt:undefined});
 const needsFacades=doc.facadeSides.length>0;
 const needsDrawings=doc.showPlan||needsFacades;
 const [drawingResult,setDrawingResult]=useState({}),[drawingRetry,setDrawingRetry]=useState(0);
 useEffect(()=>{
  if(!needsDrawings)return;
  const worker=new Worker(new URL('../calculations/assignment-facades.worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>setDrawingResult({...data,key:drawingKey});
  worker.onerror=()=>setDrawingResult({error:'Ошибка построения чертежей. Повторите подготовку.',key:drawingKey});
  worker.postMessage(JSON.parse(drawingKey));return()=>worker.terminate();
 },[drawingKey,needsDrawings,drawingRetry]);
 const drawingPending=needsDrawings&&drawingResult.key!==drawingKey;
 const drawingError=needsDrawings&&drawingResult.key===drawingKey?(drawingResult.error||(needsFacades?drawingResult.facadeError:'')):'';
 const outputDisabled=busy||drawingPending||Boolean(drawingError);

 const section=doc.sections.find(s=>s.id===selected)||doc.sections[0];
 const update=fn=>commit(next=>{const draft=normalizeTechnicalAssignment(next.technicalAssignment,next);fn(draft);next.technicalAssignment=draft;return next;});
 const updateRow=(id,changes)=>update(d=>{const row=d.sections.find(s=>s.id===section.id)?.rows.find(r=>r.id===id);if(row)Object.assign(row,changes);});
 const refresh=()=>commit(next=>{next.technicalAssignment=refreshAssignmentSources(next.technicalAssignment,next);return next;});
 const print=()=>{
  if(outputDisabled)return;setNotice('');const win=window.open('','_blank');if(!win){setNotice('Разрешите открытие окна печати для калькулятора.');return;}
  win.document.open();win.document.write(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(doc.header.title)}</title><style>${TZ_PRINT_CSS}</style></head><body><nav class="tz-print-toolbar"><button id="tz-print" type="button">Печать / PDF</button><span>На iPad: печать или «Поделиться» в браузере</span></nav>${printableDocumentMarkup(documentRef.current)}</body></html>`);win.document.close();
  const start=()=>{win.document.getElementById('tz-print')?.addEventListener('click',()=>win.print());win.focus();win.print();};
  if(win.document.readyState==='complete')start();else win.addEventListener('load',start,{once:true});
 };
 const pdf=async share=>{
  if(outputDisabled)return;setBusy(true);setNotice('Готовлю PDF…');
  try{
   const {downloadEstimatePdf}=await import('../export/download-estimate-pdf.js');
   const blob=await downloadEstimatePdf(documentRef.current,`ТЗ_ЭФТ_${project.meta?.projectNum||'проект'}`,{save:false});
   const file=new File([blob],`ТЗ_ЭФТ_${String(project.meta?.projectNum||'проект').replace(/[<>:"/\\|?*]/g,'-')}.pdf`,{type:'application/pdf'});
   if(share&&navigator.share&&navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file],title:doc.header.title});setNotice('ТЗ передано в выбранное приложение.');return;}catch(e){if(e.name==='AbortError'){setNotice('Отправка отменена.');return;}}
   }
   downloadProjectBlob(file);setNotice(share?'PDF сохранён. Прикрепите его к письму или сообщению.':'PDF сохранён.');
  }catch(e){setNotice(`Не удалось подготовить PDF: ${e.message}. Используйте печать / PDF.`);}finally{setBusy(false);}
 };
 const moveSection=delta=>update(d=>{const i=d.sections.findIndex(s=>s.id===section.id),j=i+delta;if(j>=0&&j<d.sections.length)[d.sections[i],d.sections[j]]=[d.sections[j],d.sections[i]];});
 return <div className="screen tz-screen"><ScreenHeader title="Техническое задание" description="Настройте приложение к договору, проверьте предпросмотр и выдайте клиенту. Правки ТЗ сохраняются в проекте и не меняют расчёт."/>
  <div className="tz-actions"><div className="segmented"><button className={mode==='edit'?'active':''} onClick={()=>setMode('edit')}>Редактор</button><button className={mode==='preview'?'active':''} onClick={()=>setMode('preview')}>Предпросмотр</button></div><button className="button secondary" disabled={!canUndo} onClick={undo} aria-label="Отменить правку ТЗ"><Undo2/></button><button className="button secondary" disabled={!canRedo} onClick={redo} aria-label="Повторить правку ТЗ"><Redo2/></button><button className="button secondary" onClick={refresh}>Обновить из проекта</button><button className="button secondary" disabled={outputDisabled} onClick={print}><Printer/>Печать</button><button className="button secondary" disabled={outputDisabled} onClick={()=>pdf(false)}><Download/>PDF</button><button className="button primary" disabled={outputDisabled} onClick={()=>pdf(true)}><Share2/>Отправить</button></div>
  <p role="status">{notice||'Все изменения ТЗ автоматически сохраняются вместе с проектом.'}</p>
  {drawingPending?<p role="status">Готовлю чертежи с привязками проёмов…</p>:null}{drawingError?<p role="alert">{drawingError} <button onClick={()=>{setDrawingResult({});setDrawingRetry(n=>n+1);}}>Повторить подготовку чертежей</button></p>:null}
  {issues.length?<details className="tz-issues"><summary>Перед выдачей: {issues.length}</summary><ul>{issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></details>:null}
  {mode==='edit'?<><div className="tz-passport"><label>Тип строения<select aria-label="Тип строения" value={doc.type} onChange={e=>update(d=>Object.assign(d,applyAssignmentType(d,e.target.value)))}>{ASSIGNMENT_TYPES.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>{headers.map(([key,label])=><label key={key}>{label}<input aria-label={label} type={['date','contractDate'].includes(key)?'date':'text'} value={doc.header[key]} onChange={e=>update(d=>{d.header[key]=e.target.value;})}/></label>)}</div>
  <div className="tz-options">{[['showPlan','Добавить план с размерами'],['showSignatures','Поля подписей'],['showScope','Колонка состава заказа']].map(([key,label])=><label key={key}><input type="checkbox" checked={doc[key]} onChange={e=>update(d=>{d[key]=e.target.checked;})}/>{label}</label>)}</div><fieldset className="tz-facade-options"><legend>Фасады с размерами для печати</legend>{FACADE_SIDES.map(([side,label])=><label key={side}><input type="checkbox" checked={doc.facadeSides.includes(side)} onChange={e=>update(d=>{d.facadeSides=e.target.checked?[...d.facadeSides,side]:d.facadeSides.filter(s=>s!==side);})}/>{label}</label>)}</fieldset>
  <div className="tz-workspace"><aside className="tz-sections" aria-label="Разделы технического задания">{doc.sections.map(s=><div key={s.id}><input aria-label={`Печатать раздел: ${s.title}`} type="checkbox" checked={s.enabled} onChange={e=>update(d=>{d.sections.find(x=>x.id===s.id).enabled=e.target.checked;})}/><button className={section?.id===s.id?'active':''} onClick={()=>setSelected(s.id)}>{s.title}</button></div>)}<button className="button secondary" onClick={()=>{const id=uid();update(d=>d.sections.push({id,title:'Свой раздел',enabled:true,rows:[]}));setSelected(id);}}><Plus/>Свой раздел</button></aside>
   {section?<div className="tz-section-editor"><div className="tz-section-title"><label>Название раздела<input aria-label="Название раздела" value={section.title} onChange={e=>update(d=>{d.sections.find(s=>s.id===section.id).title=e.target.value;})}/></label><button aria-label="Раздел выше" onClick={()=>moveSection(-1)}><ArrowUp/></button><button aria-label="Раздел ниже" onClick={()=>moveSection(1)}><ArrowDown/></button><button aria-label="Удалить раздел ТЗ" onClick={()=>{if(window.confirm(`Удалить раздел «${section.title}»? Его можно вернуть отменой.`))update(d=>{d.sections=d.sections.filter(s=>s.id!==section.id);});}}><Trash2/></button></div>
   {!section.enabled?<p>Раздел скрыт в документе. Включите галочку слева, чтобы печатать его.</p>:null}
   {section.rows.map(row=><div key={row.id} className="tz-row"><div className="tz-row-head"><label><input type="checkbox" aria-label={`Печатать пункт: ${row.label}`} checked={row.enabled} onChange={e=>updateRow(row.id,{enabled:e.target.checked})}/>Печатать пункт</label><span>{row.manual?'Ручная редакция':row.sourceKey?'Из проекта':'Свой пункт'}</span><button aria-label={`Удалить пункт: ${row.label}`} onClick={()=>update(d=>{const s=d.sections.find(s=>s.id===section.id);s.rows=s.rows.filter(r=>r.id!==row.id);})}><Trash2/></button></div><label>Параметр<input aria-label="Параметр" value={row.label} onChange={e=>updateRow(row.id,{label:e.target.value})}/></label><label>Описание / характеристики<textarea aria-label="Описание / характеристики" rows={3} value={row.value} onChange={e=>updateRow(row.id,{value:e.target.value,manual:true})}/></label><label>Состав заказа<select aria-label="Состав заказа" value={row.scope} onChange={e=>updateRow(row.id,{scope:e.target.value,scopeManual:true})}><option value="agree">Согласовать</option><option value="included">Входит</option><option value="excluded">Не входит</option></select></label><label>Примечание<textarea aria-label="Примечание" rows={2} value={row.notes} onChange={e=>updateRow(row.id,{notes:e.target.value})}/></label>{row.sourceKey?<details><summary>Данные проекта и восстановление</summary><p className="tz-source">{sources[row.sourceKey]?.value||'Описание не заполнено в проекте'}</p><button onClick={()=>updateRow(row.id,{value:sources[row.sourceKey]?.value||'',scope:sources[row.sourceKey]?.scope||'agree',sourceValue:sources[row.sourceKey]?.value||'',sourceScope:sources[row.sourceKey]?.scope||'agree',manual:false,scopeManual:false})}>Взять этот пункт из проекта</button></details>:null}</div>)}
   <button className="button secondary" onClick={()=>update(d=>d.sections.find(s=>s.id===section.id).rows.push({id:uid(),label:'Свой параметр',value:'',notes:'',enabled:true,scope:'agree'}))}><Plus/>Добавить параметр</button></div>:null}</div>
<label className="tz-note">Дополнительные условия<textarea rows={4} value={doc.note} onChange={e=>update(d=>{d.note=e.target.value;})}/></label></>:null}
  <div className={mode==='preview'?'tz-preview':'tz-export-only'}><DocumentView doc={doc} project={project} documentRef={documentRef} facades={drawingResult.key===drawingKey?drawingResult.facades:null} openingData={drawingResult.key===drawingKey?drawingResult.openingData:undefined}/></div>
 </div>;
}
