import AlbumTitleForm from '../components/AlbumTitleForm.jsx';
import {usefulAssemblyPage,trimDocumentContents} from '../export/sheet-layout.js';
import {useRef,useState} from 'react';
import {Download,Printer,Archive} from 'lucide-react';
import {groupedWorkbenchPages,workbenchDocumentGroup} from './workbench-navigation.js';
import MountingAlbum from './MountingAlbum.jsx';
function OpeningPlanPreview({children}){
 const dialog=useRef(null);
 const [zoom,setZoom]=useState(100);
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" className="opening-plan-expand" onClick={()=>{setZoom(100);setOpen(true);dialog.current.showModal();}}>План на весь экран</button>
  <dialog ref={dialog} className="opening-plan-dialog" aria-label="Монтажный план на весь экран" onClose={()=>setOpen(false)}>
   <div className="opening-plan-dialog-tools">
    <button type="button" aria-label="Уменьшить план" disabled={zoom<=100} onClick={()=>setZoom(v=>v-50)}>−</button>
    <button type="button" aria-label="Сбросить увеличение" onClick={()=>setZoom(100)}>{zoom}%</button>
    <button type="button" aria-label="Увеличить план" disabled={zoom>=300} onClick={()=>setZoom(v=>v+50)}>+</button>
    <button type="button" onClick={()=>dialog.current.close()}>Закрыть</button>
   </div>
   <div className="opening-plan-dialog-scroll"><div style={{width:zoom+'%'}}>{open?children:null}</div></div>
  </dialog>
 </>;
}
export default function WorkbenchDocuments({project,report,pages,stockPages,paper,onPaper,onPrint,pending,pdfBusy,onArchive,onPurchase,onTitleChange}){
 const [kind,setKind]=useState('album'),[selected,setSelected]=useState(null),[checked,setChecked]=useState({}),[include3D,setInclude3D]=useState(true),[expanded,setExpanded]=useState(false);
 const rawList=kind==='stock'?stockPages:pages.filter(p=>kind!=='album'||expanded||usefulAssemblyPage(p)).filter(p=>include3D||!p.title.startsWith('Общий вид ·')).filter(p=>kind==='purchase'?workbenchDocumentGroup(p.title)==='Спецификации':workbenchDocumentGroup(p.title)!=='Карты раскроя');
 const list=trimDocumentContents(rawList);
 const page=list.find(p=>p.id===selected)||list[0],ids=list.filter(p=>checked[p.id]!==false).map(p=>p.id);
 const preview=page?<MountingAlbum project={project} report={report} pages={list} selectedIds={[page.id]} totalPages={pages.length} paper={paper} preview/>:null;
 return <section className="workbench-documents"><nav className="workbench-document-tabs" aria-label="Комплект документов"><button aria-pressed={kind==='album'} onClick={()=>setKind('album')}>Альбом сборки</button><button aria-pressed={kind==='stock'} onClick={()=>setKind('stock')}>Карты раскроя</button><button aria-pressed={kind==='purchase'} onClick={()=>setKind('purchase')}>Комплектация</button><button onClick={onArchive}><Archive size={16}/>Сохранённые выпуски</button></nav><div className="workbench-doc-grid"><aside className="workbench-document-list" aria-label="Листы альбома"><h2>Листы альбома</h2><label><input type="checkbox" checked={!!list.length&&ids.length===list.length} onChange={e=>setChecked(old=>({...old,...Object.fromEntries(list.map(p=>[p.id,e.target.checked]))}))}/>Все листы</label>{groupedWorkbenchPages(list).map(group=><details key={group.name} open={group.pages.some(p=>p.id===page?.id)||undefined}><summary>{group.name} · {group.pages.length}</summary>{group.pages.map(p=><div key={p.id}><input type="checkbox" aria-label={`Включить лист ${p.title}`} checked={checked[p.id]!==false} onChange={e=>setChecked(old=>({...old,[p.id]:e.target.checked}))}/><button aria-current={page?.id===p.id?'true':undefined} onClick={()=>setSelected(p.id)}>{p.title}</button></div>)}</details>)}</aside><div className="workbench-document-preview">{page?.layout==='opening-plan'?<OpeningPlanPreview>{preview}</OpeningPlanPreview>:null}{page?preview:<p>Для выбранного комплекта пока нет листов.</p>}</div><aside className="workbench-document-options"><h2>Параметры документа</h2><AlbumTitleForm project={project} onChange={onTitleChange}/><label>Формат<select aria-label="Формат комплекта" value={paper} onChange={e=>onPaper(e.target.value)}><option>A3</option><option>A4</option></select></label><label><span><input type="checkbox" checked={include3D} onChange={e=>setInclude3D(e.target.checked)}/> Общий 3D-вид дома</span></label><label><span><input type="checkbox" checked={expanded} onChange={e=>setExpanded(e.target.checked)}/> Расширенный комплект: справочные листы, каталоги и сводные ведомости</span></label><p>{ids.length} листов выбрано</p><small>Оформление по образцу «Мичуринец АС2»: рамка, штамп и спецификации. Каждый чертёж — на одном листе; одинаковые позиции объединены в пределах ведомости.</small><button className="workbench-primary" disabled={pending||pdfBusy||!ids.length} onClick={()=>onPrint(ids,true,list)}><Download size={17}/>{pdfBusy?'Формирую PDF…':'Скачать PDF'}</button><button disabled={pending||pdfBusy||!ids.length} onClick={()=>onPrint(ids,false,list)}><Printer size={17}/>Печать выбранных</button>{page?<button disabled={pending||pdfBusy} onClick={()=>onPrint([page.id],true,list)}>PDF текущего листа</button>:null}{kind==='purchase'?<button onClick={onPurchase}>Закупка и CSV</button>:null}<small>Текущая модель · {report.revision}. Сохранённые выпуски открываются отдельно.</small></aside></div></section>;
}
